import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import {
  comparePackageDuration,
  DAY_DURATION_PRESETS,
  decodeDuration,
  DurationUnit,
  encodeDuration,
  formatDuration,
  HOUR_DURATION_PRESETS,
} from '../../lib/duration';
import { Category, Package, Product } from '../../types';
import { Field, Modal, PaginationBar, SortDir, SortTh, inp, sel, ta } from './AdminShared';
import { ProductFilterFocus } from './adminTypes';
import { ThumbnailUploader } from './ThumbnailUploader';
import {
  Check, Copy, Database, Edit2, Image as ImageIcon, LayoutGrid, Plus, Save, Search, SlidersHorizontal, Table2, Trash2, X,
} from 'lucide-react';

interface AdminProductsSectionProps {
  categories: Category[];
  products: Product[];
  packages: Package[];
  stockCounts: Record<string, number>;
  productFocus?: ProductFilterFocus | null;
  onOpenProductStock: (productId: string) => void;
  onReload: () => void;
}

type HealthFilter = 'all' | 'active' | 'hidden' | 'low' | 'out';
type ProdSortKey = 'sort_order' | 'name' | 'min_price' | 'stock';

interface DraftPackageSeed {
  key: string;
  label: string;
  daysValue: number;
  enabled: boolean;
  price: string;
}

const INITIAL_DRAFT_SEEDS: DraftPackageSeed[] = [
  ...HOUR_DURATION_PRESETS.filter(h => [1, 3, 6, 12].includes(h)).map(h => ({
    key: `h-${h}`,
    label: `${h}h`,
    daysValue: encodeDuration(h, 'hours'),
    enabled: false,
    price: '',
  })),
  ...DAY_DURATION_PRESETS.map(d => ({
    key: `d-${d}`,
    label: `${d}d`,
    daysValue: encodeDuration(d, 'days'),
    enabled: false,
    price: '',
  })),
];

const QUICK_INSPECTOR_PRESETS: { label: string; unit: DurationUnit; amount: number }[] = [
  { label: '+ 1h', unit: 'hours', amount: 1 },
  { label: '+ 3h', unit: 'hours', amount: 3 },
  { label: '+ 6h', unit: 'hours', amount: 6 },
  { label: '+ 12h', unit: 'hours', amount: 12 },
  { label: '+ 1d', unit: 'days', amount: 1 },
  { label: '+ 3d', unit: 'days', amount: 3 },
  { label: '+ 7d', unit: 'days', amount: 7 },
  { label: '+ 30d', unit: 'days', amount: 30 },
];

export function AdminProductsSection({
  categories,
  products,
  packages,
  stockCounts,
  productFocus,
  onOpenProductStock,
  onReload,
}: AdminProductsSectionProps) {
  const { showSuccess, showError } = useToast();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [sortKey, setSortKey] = useState<ProdSortKey>('sort_order');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkCat, setBulkCat] = useState('');
  const [bulkAdjType, setBulkAdjType] = useState<'percent' | 'fixed'>('percent');
  const [bulkAdjValue, setBulkAdjValue] = useState('');

  // Product Inspector Modal
  const [inspectProdId, setInspectProdId] = useState<string | null>(null);
  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [restockPkgId, setRestockPkgId] = useState<string | null>(null);
  const [restockType, setRestockType] = useState<'key' | 'credential' | 'custom'>('key');
  const [restockBulkMode, setRestockBulkMode] = useState(true);
  const [restockSingleVal, setRestockSingleVal] = useState('');
  const [restockUser, setRestockUser] = useState('');
  const [restockPass, setRestockPass] = useState('');
  const [restockBulkText, setRestockBulkText] = useState('');
  const [restockSaving, setRestockSaving] = useState(false);

  // Product Editor Modal
  const [showProdModal, setShowProdModal] = useState(false);
  const [editProd, setEditProd] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCat, setPCat] = useState('');
  const [pImg, setPImg] = useState('');
  const [pActive, setPActive] = useState(true);
  const [pSort, setPSort] = useState(0);
  const [draftSeeds, setDraftSeeds] = useState<DraftPackageSeed[]>(INITIAL_DRAFT_SEEDS);
  const [prodSaving, setProdSaving] = useState(false);

  // Package Modal inside Inspector
  const [showPkgModal, setShowPkgModal] = useState(false);
  const [editPkg, setEditPkg] = useState<Package | null>(null);
  const [kgProd, setKgProd] = useState('');
  const [kgUnit, setKgUnit] = useState<DurationUnit>('days');
  const [kgAmount, setKgAmount] = useState<number>(30);
  const [kgKeepRawCode, setKgKeepRawCode] = useState<number | null>(null);
  const [kgPrice, setKgPrice] = useState<number>(0);
  const [kgActive, setKgActive] = useState(true);
  const [pkgSaving, setPkgSaving] = useState(false);

  useEffect(() => {
    if (productFocus?.categoryName) {
      setCatFilter(productFocus.categoryName);
    }
  }, [productFocus]);

  const productMetrics = useMemo(() => {
    const map: Record<string, { pkgs: Package[]; totalStock: number; minPrice: number | null }> = {};
    products.forEach(p => {
      map[p.id] = { pkgs: [], totalStock: 0, minPrice: null };
    });
    packages.forEach(pk => {
      const bucket = map[pk.product_id];
      if (!bucket) return;
      bucket.pkgs.push(pk);
      bucket.totalStock += stockCounts[pk.id] ?? 0;
      const pr = Number(pk.price);
      if (Number.isFinite(pr) && (bucket.minPrice === null || pr < bucket.minPrice)) {
        bucket.minPrice = pr;
      }
    });
    Object.values(map).forEach(b => b.pkgs.sort(comparePackageDuration));
    return map;
  }, [products, packages, stockCounts]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach(p => {
      const k = p.category || 'Uncategorized';
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }, [products]);

  const summary = useMemo(() => {
    let active = 0;
    let low = 0;
    let out = 0;
    products.forEach(p => {
      if (p.is_active) active += 1;
      const st = productMetrics[p.id]?.totalStock ?? 0;
      if (st === 0) out += 1;
      else if (st <= 5) low += 1;
    });
    return { active, hidden: products.length - active, low, out };
  }, [products, productMetrics]);

  const inspectedProduct = useMemo(
    () => (inspectProdId ? products.find(p => p.id === inspectProdId) || null : null),
    [inspectProdId, products],
  );

  useEffect(() => {
    setSelectedIds(prev => prev.filter(id => products.some(p => p.id === id)));
  }, [products]);

  useEffect(() => {
    if (categories.length > 0 && !bulkCat) {
      setBulkCat(categories[0].name);
    }
  }, [categories, bulkCat]);

  useEffect(() => {
    setPage(0);
  }, [search, catFilter, healthFilter, sortKey, sortDir, pageSize]);

  const filteredAndSortedProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter(p => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      const m = productMetrics[p.id] || { pkgs: [], totalStock: 0, minPrice: null };
      if (healthFilter === 'active' && !p.is_active) return false;
      if (healthFilter === 'hidden' && p.is_active) return false;
      if (healthFilter === 'low' && (m.totalStock === 0 || m.totalStock > 5)) return false;
      if (healthFilter === 'out' && m.totalStock > 0) return false;
      if (!q) return true;
      const planMatch = m.pkgs.some(
        pk =>
          formatDuration(pk.days, 'short').toLowerCase().includes(q) ||
          formatDuration(pk.days, 'long').toLowerCase().includes(q),
      );
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        planMatch
      );
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const ma = productMetrics[a.id];
      const mb = productMetrics[b.id];
      if (sortKey === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortKey === 'min_price') {
        return ((ma?.minPrice ?? Number.MAX_SAFE_INTEGER) - (mb?.minPrice ?? Number.MAX_SAFE_INTEGER)) * dir;
      }
      if (sortKey === 'stock') return ((ma?.totalStock ?? 0) - (mb?.totalStock ?? 0)) * dir;
      return ((Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)) * dir;
    });
  }, [products, search, catFilter, healthFilter, productMetrics, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedProducts.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedProducts = useMemo(
    () => filteredAndSortedProducts.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [filteredAndSortedProducts, safePage, pageSize],
  );

  const handleSort = (key: ProdSortKey) => {
    if (sortKey === key) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'stock' ? 'desc' : 'asc');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const allPagedSelected = pagedProducts.length > 0 && pagedProducts.every(p => selectedIds.includes(p.id));
  const toggleSelectAllPaged = () => {
    if (allPagedSelected) {
      const pagedSet = new Set(pagedProducts.map(p => p.id));
      setSelectedIds(prev => prev.filter(id => !pagedSet.has(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...pagedProducts.map(p => p.id)])));
    }
  };

  // Product CRUD
  const openAddProduct = () => {
    setEditProd(null);
    setPName('');
    setPDesc('');
    setPCat(catFilter !== 'all' ? catFilter : (categories[0]?.name || ''));
    setPImg('');
    setPActive(true);
    setPSort(0);
    setDraftSeeds(INITIAL_DRAFT_SEEDS.map(s => ({ ...s, enabled: false, price: '' })));
    setShowProdModal(true);
  };

  const openEditProduct = (p: Product) => {
    setEditProd(p);
    setPName(p.name);
    setPDesc(p.description || '');
    setPCat(p.category);
    setPImg(p.image_url || '');
    setPActive(p.is_active);
    setPSort(p.sort_order);
    setShowProdModal(true);
  };

  const saveProd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) { showError('Product name required'); return; }
    setProdSaving(true);
    try {
      const matchedCat = categories.find(c => c.name === pCat);
      const pl = {
        name: pName.trim(),
        description: pDesc,
        category: pCat,
        category_id: matchedCat?.id || null,
        image_url: pImg.trim(),
        is_active: pActive,
        sort_order: Number(pSort) || 0,
      };
      if (editProd) {
        const { error } = await supabase.from('products').update(pl).eq('id', editProd.id);
        if (error) throw error;
        showSuccess('Product updated');
      } else {
        const { data, error } = await supabase.from('products').insert([pl]).select('id').single();
        if (error) throw error;

        const enabledSeeds = draftSeeds.filter(s => s.enabled && s.price.trim() !== '' && Number(s.price) >= 0);
        if (data?.id && enabledSeeds.length > 0) {
          const pkgRows = enabledSeeds.map(s => ({
            product_id: data.id,
            days: s.daysValue,
            price: Number(s.price),
            is_active: true,
          }));
          const { error: pkgErr } = await supabase.from('packages').insert(pkgRows);
          if (pkgErr) throw pkgErr;
          showSuccess(`Product created with ${pkgRows.length} package(s)`);
        } else {
          showSuccess('Product created. Add duration packages inside Inspector.');
        }
        if (data?.id) setInspectProdId(data.id);
      }
      setShowProdModal(false);
      onReload();
    } catch (err: any) {
      showError(err.message);
    } finally {
      setProdSaving(false);
    }
  };

  const duplicateProduct = async (p: Product) => {
    try {
      const matchedCat = categories.find(c => c.name === p.category);
      const { data: created, error: createErr } = await supabase
        .from('products')
        .insert([{
          name: `${p.name} (Copy)`,
          description: p.description || '',
          category: p.category,
          category_id: matchedCat?.id || p.category_id || null,
          image_url: p.image_url || '',
          is_active: false,
          sort_order: Number(p.sort_order) || 0,
        }])
        .select('id')
        .single();
      if (createErr) throw createErr;

      const sourcePkgs = packages.filter(pk => pk.product_id === p.id);
      if (created?.id && sourcePkgs.length > 0) {
        const { error: pkgErr } = await supabase.from('packages').insert(
          sourcePkgs.map(pk => ({
            product_id: created.id,
            days: pk.days,
            price: Number(pk.price),
            is_active: pk.is_active,
          })),
        );
        if (pkgErr) throw pkgErr;
      }

      showSuccess(`Duplicated "${p.name}" as hidden draft (${sourcePkgs.length} packages copied)`);
      if (created?.id) setInspectProdId(created.id);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to duplicate product');
    }
  };

  const toggleProd = async (id: string, cur: boolean) => {
    const { error } = await supabase.from('products').update({ is_active: !cur }).eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess(`Product ${!cur ? 'shown' : 'hidden'}`);
      onReload();
    }
  };

  const delProd = async (p: Product) => {
    if (!confirm(`Delete "${p.name}" and its packages?`)) return;
    const { error } = await supabase.from('products').delete().eq('id', p.id);
    if (!error) {
      if (inspectProdId === p.id) setInspectProdId(null);
      showSuccess('Product deleted');
      onReload();
      return;
    }
    const msg = String(error.message || '').toLowerCase();
    if (error.code === '23503' || msg.includes('foreign key') || msg.includes('violates')) {
      if (confirm(`"${p.name}" has existing order or stock history. Hide it from the storefront instead?`)) {
        const { error: hideErr } = await supabase.from('products').update({ is_active: false }).eq('id', p.id);
        if (hideErr) showError(hideErr.message);
        else {
          showSuccess(`"${p.name}" hidden from storefront`);
          onReload();
        }
      }
    } else {
      showError(error.message);
    }
  };

  // Bulk operations
  const runBulkVisibility = async (active: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const { error } = await supabase.from('products').update({ is_active: active }).in('id', selectedIds);
      if (error) throw error;
      showSuccess(`${selectedIds.length} product(s) ${active ? 'activated' : 'hidden'}`);
      setSelectedIds([]);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Bulk update failed');
    } finally {
      setBulkBusy(false);
    }
  };

  const runBulkCategory = async () => {
    if (selectedIds.length === 0 || !bulkCat) return;
    setBulkBusy(true);
    try {
      const matchedCat = categories.find(c => c.name === bulkCat);
      const { error } = await supabase
        .from('products')
        .update({ category: bulkCat, category_id: matchedCat?.id || null })
        .in('id', selectedIds);
      if (error) throw error;
      showSuccess(`Moved ${selectedIds.length} product(s) to ${bulkCat}`);
      setSelectedIds([]);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Bulk category update failed');
    } finally {
      setBulkBusy(false);
    }
  };

  const runBulkPriceAdjust = async () => {
    const val = Number(bulkAdjValue);
    if (!Number.isFinite(val) || val === 0) {
      showError('Enter a non-zero price adjustment');
      return;
    }
    const targetPkgs = packages.filter(pk => selectedIds.includes(pk.product_id));
    if (targetPkgs.length === 0) {
      showError('Selected products have no packages to update');
      return;
    }
    const label = bulkAdjType === 'percent' ? `${val > 0 ? '+' : ''}${val}%` : `${val > 0 ? '+' : ''}৳${val}`;
    if (!confirm(`Apply ${label} price adjustment to ${targetPkgs.length} packages?`)) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(
        targetPkgs.map(pk => {
          const cur = Number(pk.price) || 0;
          const rawNext = bulkAdjType === 'percent' ? cur * (1 + val / 100) : cur + val;
          return supabase.from('packages').update({ price: Math.max(0, Math.round(rawNext)) }).eq('id', pk.id);
        }),
      );
      const firstErr = results.find(r => r.error)?.error;
      if (firstErr) throw firstErr;
      showSuccess(`Updated prices on ${targetPkgs.length} package(s)`);
      setBulkAdjValue('');
      setSelectedIds([]);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Bulk price update failed');
    } finally {
      setBulkBusy(false);
    }
  };

  // Inspector package helpers
  const openAddPackage = (productId: string, presetUnit: DurationUnit = 'days', presetAmount = 30) => {
    setEditPkg(null);
    setKgProd(productId);
    setKgUnit(presetUnit);
    setKgAmount(presetAmount);
    setKgKeepRawCode(null);
    setKgPrice(0);
    setKgActive(true);
    setShowPkgModal(true);
  };

  const openEditPackage = (pk: Package) => {
    setEditPkg(pk);
    setKgProd(pk.product_id);
    const decoded = decodeDuration(pk.days);
    if (decoded.unit === 'raw') {
      setKgKeepRawCode(pk.days);
      setKgUnit('days');
      setKgAmount(1);
    } else {
      setKgKeepRawCode(null);
      setKgUnit(decoded.unit);
      setKgAmount(Math.max(1, decoded.value));
    }
    setKgPrice(Number(pk.price));
    setKgActive(pk.is_active);
    setShowPkgModal(true);
  };

  const savePkg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kgProd) { showError('Select a product'); return; }
    setPkgSaving(true);
    try {
      const encodedDays = kgKeepRawCode ?? encodeDuration(kgAmount, kgUnit);
      const pl = { product_id: kgProd, days: encodedDays, price: Number(kgPrice), is_active: kgActive };
      if (editPkg) {
        const { error } = await supabase.from('packages').update(pl).eq('id', editPkg.id);
        if (error) throw error;
        showSuccess('Package updated');
      } else {
        const { error } = await supabase.from('packages').insert([pl]);
        if (error) throw error;
        showSuccess('Package added');
      }
      setShowPkgModal(false);
      onReload();
    } catch (err: any) {
      showError(err.message);
    } finally {
      setPkgSaving(false);
    }
  };

  const saveInlinePrice = async (pk: Package) => {
    const nextPrice = Number(inlinePrices[pk.id]);
    if (!Number.isFinite(nextPrice) || nextPrice < 0) {
      showError('Enter a valid non-negative price');
      return;
    }
    setSavingPriceId(pk.id);
    try {
      const { error } = await supabase.from('packages').update({ price: nextPrice }).eq('id', pk.id);
      if (error) throw error;
      showSuccess(`Updated ${formatDuration(pk.days, 'short')} price to ৳${nextPrice.toLocaleString()}`);
      setInlinePrices(prev => {
        const next = { ...prev };
        delete next[pk.id];
        return next;
      });
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to save price');
    } finally {
      setSavingPriceId(null);
    }
  };

  const togglePkg = async (id: string, cur: boolean) => {
    const { error } = await supabase.from('packages').update({ is_active: !cur }).eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess(`Package ${!cur ? 'activated' : 'disabled'}`);
      onReload();
    }
  };

  const delPkg = async (pk: Package) => {
    if (!confirm(`Delete the ${formatDuration(pk.days, 'long')} package?`)) return;
    const { error } = await supabase.from('packages').delete().eq('id', pk.id);
    if (!error) {
      showSuccess('Package deleted');
      onReload();
      return;
    }
    const msg = String(error.message || '').toLowerCase();
    if (error.code === '23503' || msg.includes('foreign key') || msg.includes('violates')) {
      if (confirm('This package has past orders or stock items. Disable it instead?')) {
        const { error: offErr } = await supabase.from('packages').update({ is_active: false }).eq('id', pk.id);
        if (offErr) showError(offErr.message);
        else {
          showSuccess('Package disabled');
          onReload();
        }
      }
    } else {
      showError(error.message);
    }
  };

  const openInlineRestock = (pkgId: string) => {
    if (restockPkgId === pkgId) { setRestockPkgId(null); return; }
    setRestockPkgId(pkgId);
    setRestockType('key');
    setRestockBulkMode(true);
    setRestockSingleVal('');
    setRestockUser('');
    setRestockPass('');
    setRestockBulkText('');
  };

  const submitInlineRestock = async (pkgId: string) => {
    setRestockSaving(true);
    try {
      if (restockBulkMode) {
        const lines = restockBulkText.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) { showError('Paste at least one stock line'); return; }
        const rows = lines.map(v => {
          if (restockType === 'credential') {
            const sep = v.includes(':') ? ':' : /\s+/;
            const parts = v.split(sep);
            return { package_id: pkgId, item_type: restockType, username: parts[0] || '', password: parts.slice(1).join(':') || '', is_sold: false };
          }
          return { package_id: pkgId, item_type: restockType, key_value: v, is_sold: false };
        });
        const { error } = await supabase.from('stock_items').insert(rows);
        if (error) throw error;
        showSuccess(`Added ${rows.length} stock item${rows.length > 1 ? 's' : ''}`);
      } else {
        const row: any = { package_id: pkgId, item_type: restockType, is_sold: false };
        if (restockType === 'credential') {
          if (!restockUser.trim() || !restockPass.trim()) { showError('Enter username and password'); return; }
          row.username = restockUser.trim();
          row.password = restockPass.trim();
        } else {
          if (!restockSingleVal.trim()) { showError('Enter a key or value'); return; }
          row.key_value = restockSingleVal.trim();
        }
        const { error } = await supabase.from('stock_items').insert([row]);
        if (error) throw error;
        showSuccess('Stock item added');
      }
      setRestockPkgId(null);
      setRestockBulkText('');
      setRestockSingleVal('');
      setRestockUser('');
      setRestockPass('');
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to add stock');
    } finally {
      setRestockSaving(false);
    }
  };

  const encodedPreview = kgKeepRawCode ?? encodeDuration(kgAmount, kgUnit);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
      {/* Summary Strip */}
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Products</span>
          <span className="admin-summary-tile__val">{products.length}</span>
          <span className="admin-summary-tile__meta">{summary.active} active, {summary.hidden} hidden</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Duration Packages</span>
          <span className="admin-summary-tile__val">{packages.length}</span>
          <span className="admin-summary-tile__meta">Across all products</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Low Stock Products</span>
          <span className="admin-summary-tile__val" style={{ color: summary.low > 0 ? '#f59e0b' : 'var(--accent)' }}>{summary.low}</span>
          <span className="admin-summary-tile__meta">1–5 keys total</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Out of Stock</span>
          <span className="admin-summary-tile__val" style={{ color: summary.out > 0 ? '#ef4444' : 'var(--accent)' }}>{summary.out}</span>
          <span className="admin-summary-tile__meta">Needs restock</span>
        </div>
      </div>

      {/* Category Switcher + Search Toolbar */}
      <div className="admin-catalog-toolbar">
        {/* Category Pill Strip */}
        <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: 2 }} className="scrollbar-none">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`cat-pill ${catFilter === 'all' ? 'active' : ''}`}
          >
            All ({products.length})
          </button>
          {categories.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.name)}
              className={`cat-pill ${catFilter === c.name ? 'active' : ''}`}
            >
              {c.name} ({categoryCounts[c.name] || 0})
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)', pointerEvents: 'none' }} />
            <input
              style={{ ...inp, paddingLeft: '2.25rem', paddingRight: search ? '2.25rem' : '0.875rem' }}
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search products, category, or duration (e.g. 3h, 7d)..."
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', padding: 4, cursor: 'pointer', color: 'var(--text-mute)', display: 'flex', alignItems: 'center' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div className="admin-segmented" role="group" aria-label="Catalog view mode">
              <button type="button" onClick={() => setViewMode('table')} className={`admin-segmented__btn ${viewMode === 'table' ? 'active' : ''}`}>
                <Table2 size={13} /> Table
              </button>
              <button type="button" onClick={() => setViewMode('grid')} className={`admin-segmented__btn ${viewMode === 'grid' ? 'active' : ''}`}>
                <LayoutGrid size={13} /> Grid
              </button>
            </div>
            <button type="button" onClick={openAddProduct} className="btn-accent" style={{ fontSize: '0.75rem', padding: '0.52rem 0.95rem' }}>
              <Plus size={14} /> New Product
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {([
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'hidden', label: 'Hidden' },
              { key: 'low', label: 'Low Stock' },
              { key: 'out', label: 'Out of Stock' },
            ] as { key: HealthFilter; label: string }[]).map(f => (
              <button key={f.key} type="button" onClick={() => setHealthFilter(f.key)} className={`cat-pill ${healthFilter === f.key ? 'active' : ''}`}>
                {f.label}
              </button>
            ))}
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-mute)' }}>
            {filteredAndSortedProducts.length} of {products.length} products
          </span>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="admin-bulk-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.8rem', color: 'var(--accent)' }}>{selectedIds.length} selected</span>
            <button type="button" disabled={bulkBusy} onClick={() => runBulkVisibility(true)} className="btn-ghost" style={{ padding: '0.35rem 0.65rem', fontSize: '0.7rem' }}>Activate</button>
            <button type="button" disabled={bulkBusy} onClick={() => runBulkVisibility(false)} className="btn-ghost" style={{ padding: '0.35rem 0.65rem', fontSize: '0.7rem' }}>Hide</button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <select style={{ ...sel, width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.72rem' }} value={bulkCat} onChange={e => setBulkCat(e.target.value)}>
              {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <button type="button" disabled={bulkBusy || !bulkCat} onClick={runBulkCategory} className="btn-ghost" style={{ padding: '0.35rem 0.65rem', fontSize: '0.7rem' }}>Move Category</button>

            <select style={{ ...sel, width: 'auto', padding: '0.35rem 0.55rem', fontSize: '0.72rem' }} value={bulkAdjType} onChange={e => setBulkAdjType(e.target.value as 'percent' | 'fixed')}>
              <option value="percent">% Adjust</option>
              <option value="fixed">৳ Adjust</option>
            </select>
            <input
              type="number"
              value={bulkAdjValue}
              onChange={e => setBulkAdjValue(e.target.value)}
              placeholder={bulkAdjType === 'percent' ? '+10 or -10' : '+50 or -50'}
              style={{ ...inp, width: 105, padding: '0.35rem 0.55rem', fontSize: '0.72rem' }}
            />
            <button type="button" disabled={bulkBusy || !bulkAdjValue} onClick={runBulkPriceAdjust} className="btn-accent" style={{ padding: '0.35rem 0.7rem', fontSize: '0.7rem' }}>Apply Price</button>
            <button type="button" disabled={bulkBusy} onClick={() => setSelectedIds([])} className="btn-ghost" style={{ padding: '0.35rem 0.55rem', fontSize: '0.7rem' }}>Clear</button>
          </div>
        </div>
      )}

      {/* Table / Grid Views */}
      {viewMode === 'table' ? (
        <div className="admin-surface-card">
          <div className="table-wrap" style={{ borderRadius: 0 }}>
            <table className="lumen-table" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input type="checkbox" checked={allPagedSelected} onChange={toggleSelectAllPaged} aria-label="Select all products on page" style={{ width: 15, height: 15, accentColor: 'var(--accent)', cursor: 'pointer' }} />
                  </th>
                  <SortTh label="Product" active={sortKey === 'name'} dir={sortDir} onClick={() => handleSort('name')} />
                  <th>Duration Plans</th>
                  <SortTh label="From" active={sortKey === 'min_price'} dir={sortDir} onClick={() => handleSort('min_price')} />
                  <SortTh label="Stock" active={sortKey === 'stock'} dir={sortDir} onClick={() => handleSort('stock')} />
                  <SortTh label="Order" active={sortKey === 'sort_order'} dir={sortDir} onClick={() => handleSort('sort_order')} />
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedProducts.map(p => {
                  const m = productMetrics[p.id] || { pkgs: [], totalStock: 0, minPrice: null };
                  const checked = selectedIds.includes(p.id);
                  return (
                    <tr key={p.id}>
                      <td>
                        <input type="checkbox" checked={checked} onChange={() => toggleSelect(p.id)} aria-label={`Select ${p.name}`} style={{ width: 15, height: 15, accentColor: 'var(--accent)', cursor: 'pointer' }} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 190 }}>
                          <div
                            onClick={() => setInspectProdId(p.id)}
                            style={{ width: 48, height: 30, borderRadius: 6, overflow: 'hidden', background: 'var(--bg-2)', border: '1px solid var(--line)', flexShrink: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            {p.image_url ? (
                              <img src={p.image_url} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} referrerPolicy="no-referrer" />
                            ) : (
                              <ImageIcon size={14} color="var(--text-faint)" />
                            )}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <button type="button" onClick={() => setInspectProdId(p.id)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text)', fontWeight: 600, fontSize: '0.82rem', textAlign: 'left', display: 'block' }}>
                              {p.name}
                            </button>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.64rem', color: 'var(--text-mute)' }}>
                              {p.category || 'Uncategorized'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxWidth: 300 }}>
                          {m.pkgs.map(pk => {
                            const avail = stockCounts[pk.id] ?? 0;
                            return (
                              <button
                                key={pk.id}
                                type="button"
                                onClick={() => setInspectProdId(p.id)}
                                className="admin-plan-chip"
                                title={`${formatDuration(pk.days, 'long')} · ৳${Number(pk.price).toLocaleString()} · ${avail} in stock`}
                                style={{
                                  cursor: 'pointer',
                                  opacity: pk.is_active ? 1 : 0.55,
                                  borderColor: avail === 0 ? 'rgba(239,68,68,0.35)' : avail <= 3 ? 'rgba(245,158,11,0.4)' : 'var(--line-2)',
                                }}
                              >
                                <span style={{ color: 'var(--text)' }}>{formatDuration(pk.days, 'short')}</span>
                                <span style={{ color: 'var(--accent)' }}>৳{Number(pk.price).toLocaleString()}</span>
                              </button>
                            );
                          })}
                          {m.pkgs.length === 0 && (
                            <button type="button" onClick={() => openAddPackage(p.id)} className="admin-plan-chip" style={{ cursor: 'pointer', color: 'var(--accent)', borderStyle: 'dashed' }}>
                              + Add plan
                            </button>
                          )}
                        </div>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                        {m.minPrice !== null ? `৳${m.minPrice.toLocaleString()}` : '—'}
                      </td>
                      <td>
                        <span className={`badge ${m.totalStock === 0 ? 'badge-red' : m.totalStock <= 5 ? 'badge-yellow' : 'badge-green'}`}>
                          {m.totalStock}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-mute)' }}>{p.sort_order}</td>
                      <td>
                        <button type="button" onClick={() => toggleProd(p.id, p.is_active)} className={`badge ${p.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer' }}>
                          {p.is_active ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <button type="button" onClick={() => setInspectProdId(p.id)} className="btn-ghost" style={{ padding: '0.32rem 0.6rem', fontSize: '0.7rem' }}>
                            <SlidersHorizontal size={12} /> Manage
                          </button>
                          <button type="button" onClick={() => duplicateProduct(p)} title="Duplicate product" aria-label={`Duplicate ${p.name}`} style={{ width: 28, height: 28, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                            <Copy size={12} />
                          </button>
                          <button type="button" onClick={() => openEditProduct(p)} title="Edit product" aria-label={`Edit ${p.name}`} style={{ width: 28, height: 28, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                            <Edit2 size={12} />
                          </button>
                          <button type="button" onClick={() => delProd(p)} title="Delete product" aria-label={`Delete ${p.name}`} style={{ width: 28, height: 28, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {pagedProducts.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '2.25rem', color: 'var(--text-mute)' }}>No products matched your filter.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar page={safePage} pageSize={pageSize} totalItems={filteredAndSortedProducts.length} onPageChange={setPage} onPageSizeChange={n => { setPageSize(n); setPage(0); }} />
        </div>
      ) : (
        <>
          <div className="admin-prod-grid">
            {pagedProducts.map(p => {
              const m = productMetrics[p.id] || { pkgs: [], totalStock: 0, minPrice: null };
              const checked = selectedIds.includes(p.id);
              return (
                <div key={p.id} className="admin-prod-card" style={checked ? { borderColor: 'var(--accent)' } : undefined}>
                  <div onClick={() => setInspectProdId(p.id)} style={{ position: 'relative', aspectRatio: '16/9', background: 'var(--bg-2)', borderBottom: '1px solid var(--line)', overflow: 'hidden', cursor: 'pointer' }}>
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} referrerPolicy="no-referrer" />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)' }}>
                        <ImageIcon size={28} />
                      </div>
                    )}
                    <div style={{ position: 'absolute', top: 8, left: 8, right: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <input type="checkbox" checked={checked} onClick={e => e.stopPropagation()} onChange={() => toggleSelect(p.id)} aria-label={`Select ${p.name}`} style={{ width: 16, height: 16, accentColor: 'var(--accent)', cursor: 'pointer' }} />
                        <span className="badge badge-dim" style={{ background: 'rgba(0,0,0,0.68)', color: '#fff', borderColor: 'rgba(255,255,255,0.18)' }}>
                          {p.category || 'Uncategorized'}
                        </span>
                      </div>
                      <button type="button" onClick={e => { e.stopPropagation(); toggleProd(p.id, p.is_active); }} className={`badge ${p.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer' }}>
                        {p.is_active ? 'Active' : 'Hidden'}
                      </button>
                    </div>
                  </div>

                  <div style={{ padding: '1.05rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text)' }}>{p.name}</div>
                      <span className={`badge ${m.totalStock === 0 ? 'badge-red' : m.totalStock <= 5 ? 'badge-yellow' : 'badge-green'}`}>
                        {m.totalStock} stock
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {m.pkgs.slice(0, 4).map(pk => (
                        <span key={pk.id} className="admin-plan-chip">
                          <span>{formatDuration(pk.days, 'short')}</span>
                          <span style={{ color: 'var(--accent)' }}>৳{Number(pk.price).toLocaleString()}</span>
                        </span>
                      ))}
                      {m.pkgs.length > 4 && (
                        <span className="admin-plan-chip" style={{ color: 'var(--text-mute)' }}>
                          +{m.pkgs.length - 4} more
                        </span>
                      )}
                      {m.pkgs.length === 0 && <span style={{ fontSize: '0.74rem', color: 'var(--text-mute)' }}>No duration packages</span>}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid var(--line)' }}>
                      <button type="button" onClick={() => setInspectProdId(p.id)} className="btn-ghost" style={{ flex: 1, padding: '0.46rem 0.7rem', fontSize: '0.74rem', justifyContent: 'center' }}>
                        <SlidersHorizontal size={13} /> Manage
                      </button>
                      <button type="button" onClick={() => duplicateProduct(p)} aria-label={`Duplicate ${p.name}`} style={{ width: 34, height: 34, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                        <Copy size={13} />
                      </button>
                      <button type="button" onClick={() => openEditProduct(p)} aria-label={`Edit ${p.name}`} style={{ width: 34, height: 34, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                        <Edit2 size={13} />
                      </button>
                      <button type="button" onClick={() => delProd(p)} aria-label={`Delete ${p.name}`} style={{ width: 34, height: 34, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {pagedProducts.length === 0 && (
              <div style={{ gridColumn: '1 / -1', padding: '2.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.82rem' }}>No products matched your filter.</div>
            )}
          </div>
          {filteredAndSortedProducts.length > pageSize && (
            <div className="admin-surface-card">
              <PaginationBar page={safePage} pageSize={pageSize} totalItems={filteredAndSortedProducts.length} onPageChange={setPage} onPageSizeChange={n => { setPageSize(n); setPage(0); }} />
            </div>
          )}
        </>
      )}

      {/* Product Workspace Inspector Modal */}
      {inspectedProduct && (() => {
        const prodPkgs = productMetrics[inspectedProduct.id]?.pkgs || [];
        const totalAvail = productMetrics[inspectedProduct.id]?.totalStock || 0;
        return (
          <Modal
            title={`Manage Product: ${inspectedProduct.name}`}
            maxWidth={780}
            onClose={() => { setInspectProdId(null); setRestockPkgId(null); }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center', padding: '0.85rem', borderRadius: 14, background: 'var(--glass)', border: '1px solid var(--line)' }}>
                <div style={{ width: 112, aspectRatio: '16/9', borderRadius: 10, overflow: 'hidden', background: 'var(--bg-2)', flexShrink: 0 }}>
                  {inspectedProduct.image_url ? (
                    <img src={inspectedProduct.image_url} alt={inspectedProduct.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} referrerPolicy="no-referrer" />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)' }}>
                      <ImageIcon size={20} />
                    </div>
                  )}
                </div>
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--text)' }}>{inspectedProduct.name}</span>
                    <span className="badge badge-dim">{inspectedProduct.category || 'Uncategorized'}</span>
                    <button type="button" onClick={() => toggleProd(inspectedProduct.id, inspectedProduct.is_active)} className={`badge ${inspectedProduct.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer' }}>
                      {inspectedProduct.is_active ? 'Active' : 'Hidden'}
                    </button>
                    <span className={`badge ${totalAvail > 0 ? 'badge-blue' : 'badge-red'}`}>{totalAvail} total stock</span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-mute)', marginTop: 4 }}>
                    {inspectedProduct.description || 'No description'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => { setInspectProdId(null); onOpenProductStock(inspectedProduct.id); }} className="btn-ghost" style={{ padding: '0.42rem 0.72rem', fontSize: '0.72rem' }}>
                    <Database size={12} /> Stock Vault
                  </button>
                  <button type="button" onClick={() => duplicateProduct(inspectedProduct)} className="btn-ghost" style={{ padding: '0.42rem 0.72rem', fontSize: '0.72rem' }}>
                    <Copy size={12} /> Duplicate
                  </button>
                  <button type="button" onClick={() => openEditProduct(inspectedProduct)} className="btn-ghost" style={{ padding: '0.42rem 0.72rem', fontSize: '0.72rem' }}>
                    <Edit2 size={12} /> Edit
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text)' }}>
                    Duration Packages ({prodPkgs.length})
                  </span>
                  <button type="button" onClick={() => openAddPackage(inspectedProduct.id, 'hours', 3)} className="btn-accent" style={{ padding: '0.42rem 0.8rem', fontSize: '0.72rem' }}>
                    <Plus size={13} /> Custom Package
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-mute)', marginRight: '0.25rem' }}>Quick add:</span>
                  {QUICK_INSPECTOR_PRESETS.map(pr => (
                    <button key={pr.label} type="button" onClick={() => openAddPackage(inspectedProduct.id, pr.unit, pr.amount)} className="cat-pill" style={{ fontSize: '0.68rem', padding: '0.25rem 0.6rem' }}>
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {prodPkgs.map(pk => {
                  const avail = stockCounts[pk.id] ?? 0;
                  const draftPrice = inlinePrices[pk.id] ?? String(pk.price);
                  const isPriceDirty = inlinePrices[pk.id] !== undefined && Number(inlinePrices[pk.id]) !== Number(pk.price);
                  const isRestocking = restockPkgId === pk.id;

                  return (
                    <div key={pk.id} style={{ borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)', padding: '0.75rem 0.85rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text)', minWidth: 82 }}>
                            {formatDuration(pk.days, 'long')}
                          </span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-mute)' }}>৳</span>
                            <input
                              type="number"
                              min={0}
                              aria-label={`Price for ${formatDuration(pk.days, 'long')}`}
                              value={draftPrice}
                              onChange={e => setInlinePrices(prev => ({ ...prev, [pk.id]: e.target.value }))}
                              style={{ ...inp, width: 88, padding: '0.3rem 0.5rem', fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}
                            />
                            {isPriceDirty && (
                              <button type="button" disabled={savingPriceId === pk.id} onClick={() => saveInlinePrice(pk)} className="btn-accent" style={{ padding: '0.3rem 0.55rem', fontSize: '0.68rem' }}>
                                <Check size={12} /> Save
                              </button>
                            )}
                          </div>
                          <span className={`badge ${avail > 0 ? 'badge-green' : 'badge-red'}`}>{avail} in stock</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <button type="button" onClick={() => openInlineRestock(pk.id)} className={isRestocking ? 'btn-ghost' : 'btn-accent'} style={{ padding: '0.34rem 0.62rem', fontSize: '0.68rem' }}>
                            <Plus size={11} /> {isRestocking ? 'Close' : 'Quick Restock'}
                          </button>
                          <button type="button" onClick={() => togglePkg(pk.id, pk.is_active)} className={`badge ${pk.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer', padding: '0.28rem 0.55rem', fontSize: '0.65rem' }}>
                            {pk.is_active ? 'Active' : 'Off'}
                          </button>
                          <button type="button" onClick={() => openEditPackage(pk)} aria-label={`Edit ${formatDuration(pk.days, 'long')}`} style={{ width: 28, height: 28, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                            <Edit2 size={12} />
                          </button>
                          <button type="button" onClick={() => delPkg(pk)} aria-label={`Delete ${formatDuration(pk.days, 'long')}`} style={{ width: 28, height: 28, background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.18)', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {isRestocking && (
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                            <select style={{ ...sel, width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.72rem' }} value={restockType} onChange={e => setRestockType(e.target.value as 'key' | 'credential' | 'custom')}>
                              <option value="key">License Key</option>
                              <option value="credential">Credentials</option>
                              <option value="custom">Custom</option>
                            </select>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
                              <input type="checkbox" checked={restockBulkMode} onChange={e => setRestockBulkMode(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
                              Bulk (one per line)
                            </label>
                          </div>

                          {restockBulkMode ? (
                            <textarea
                              style={{ ...ta, minHeight: 88, fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}
                              value={restockBulkText}
                              onChange={e => setRestockBulkText(e.target.value)}
                              placeholder={restockType === 'credential' ? 'user1:pass1\nuser2:pass2' : 'KEY-001\nKEY-002'}
                            />
                          ) : restockType === 'credential' ? (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                              <input style={inp} type="text" value={restockUser} onChange={e => setRestockUser(e.target.value)} placeholder="Username" />
                              <input style={inp} type="text" value={restockPass} onChange={e => setRestockPass(e.target.value)} placeholder="Password" />
                            </div>
                          ) : (
                            <input style={inp} type="text" value={restockSingleVal} onChange={e => setRestockSingleVal(e.target.value)} placeholder="XXXX-XXXX-XXXX" />
                          )}

                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                            <button type="button" onClick={() => setRestockPkgId(null)} className="btn-ghost" style={{ padding: '0.38rem 0.75rem', fontSize: '0.72rem' }}>Cancel</button>
                            <button type="button" disabled={restockSaving} onClick={() => submitInlineRestock(pk.id)} className="btn-accent" style={{ padding: '0.38rem 0.85rem', fontSize: '0.72rem' }}>
                              <Save size={12} /> {restockSaving ? 'Saving...' : 'Insert Stock'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {prodPkgs.length === 0 && (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.78rem', border: '1px dashed var(--line-2)', borderRadius: 12 }}>
                    No packages yet. Add an hours or days package above to start selling.
                  </div>
                )}
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Product Modal */}
      {showProdModal && (
        <Modal title={editProd ? 'Edit Product' : 'Add Product'} maxWidth={620} onClose={() => setShowProdModal(false)}>
          <form onSubmit={saveProd} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Thumbnail">
              <ThumbnailUploader value={pImg} onChange={setPImg} folder="products" aspect="16/9" />
            </Field>
            <Field label="Product Name"><input style={inp} type="text" value={pName} onChange={e => setPName(e.target.value)} required /></Field>
            <Field label="Description"><textarea style={ta} value={pDesc} onChange={e => setPDesc(e.target.value)} /></Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '0.65rem' }}>
              <Field label="Category">
                <select style={sel} value={pCat} onChange={e => setPCat(e.target.value)}>
                  {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Sort Order"><input style={inp} type="number" value={pSort} onChange={e => setPSort(Number(e.target.value))} /></Field>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
              <input type="checkbox" checked={pActive} onChange={e => setPActive(e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--accent)' }} />
              Active (visible to customers)
            </label>

            {!editProd && (
              <div style={{ padding: '0.75rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text)' }}>Quick Initial Packages (optional)</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '0.45rem' }}>
                  {draftSeeds.map((seed, idx) => (
                    <div key={seed.key} style={{ padding: '0.45rem', borderRadius: 9, border: `1px solid ${seed.enabled ? 'var(--accent-g)' : 'var(--line-2)'}`, background: seed.enabled ? 'var(--accent-s)' : 'var(--bg-1)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={seed.enabled}
                          onChange={e => {
                            const checked = e.target.checked;
                            setDraftSeeds(prev => prev.map((x, i) => (i === idx ? { ...x, enabled: checked } : x)));
                          }}
                          style={{ accentColor: 'var(--accent)' }}
                        />
                        {seed.label}
                      </label>
                      {seed.enabled && (
                        <input
                          type="number"
                          min={0}
                          placeholder="Price ৳"
                          value={seed.price}
                          onChange={e => {
                            const val = e.target.value;
                            setDraftSeeds(prev => prev.map((x, i) => (i === idx ? { ...x, price: val } : x)));
                          }}
                          style={{ ...inp, padding: '0.3rem 0.45rem', fontSize: '0.74rem', fontFamily: 'var(--font-mono)' }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowProdModal(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={prodSaving} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Save size={13} /> {prodSaving ? 'Saving...' : editProd ? 'Update' : 'Create'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Package Modal (inside Product Inspector) */}
      {showPkgModal && (
        <Modal title={editPkg ? 'Edit Package' : 'Add Package'} onClose={() => setShowPkgModal(false)}>
          <form onSubmit={savePkg} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Product">
              <select style={sel} value={kgProd} onChange={e => setKgProd(e.target.value)}>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>

            {kgKeepRawCode !== null ? (
              <div style={{ padding: '0.7rem 0.85rem', borderRadius: 11, background: 'var(--input-bg)', border: '1px solid var(--line-2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text)' }}>
                  Legacy code: {formatDuration(kgKeepRawCode, 'long')} ({kgKeepRawCode})
                </span>
                <button type="button" onClick={() => setKgKeepRawCode(null)} className="btn-ghost" style={{ padding: '0.32rem 0.65rem', fontSize: '0.7rem' }}>
                  Switch to Hours / Days
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-mute)' }}>Duration Unit</span>
                  <div className="admin-segmented" role="group" aria-label="Duration unit">
                    <button type="button" onClick={() => { setKgUnit('hours'); if (!HOUR_DURATION_PRESETS.includes(kgAmount as any)) setKgAmount(3); }} className={`admin-segmented__btn ${kgUnit === 'hours' ? 'active' : ''}`}>Hours</button>
                    <button type="button" onClick={() => { setKgUnit('days'); if (!DAY_DURATION_PRESETS.includes(kgAmount as any)) setKgAmount(7); }} className={`admin-segmented__btn ${kgUnit === 'days' ? 'active' : ''}`}>Days</button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {(kgUnit === 'hours' ? HOUR_DURATION_PRESETS : DAY_DURATION_PRESETS).map(preset => (
                    <button key={preset} type="button" onClick={() => setKgAmount(preset)} className={`cat-pill ${kgAmount === preset ? 'active' : ''}`}>
                      {preset}{kgUnit === 'hours' ? 'h' : 'd'}
                    </button>
                  ))}
                </div>

                <Field label={`Duration (${kgUnit})`}>
                  <input style={inp} type="number" min={1} max={9999} value={kgAmount} onChange={e => setKgAmount(Number(e.target.value))} required />
                </Field>
              </>
            )}

            <Field label="Price (৳)">
              <input style={inp} type="number" min={0} value={kgPrice} onChange={e => setKgPrice(Number(e.target.value))} required />
            </Field>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <input type="checkbox" checked={kgActive} onChange={e => setKgActive(e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--accent)' }} />
                Active
              </label>
              <span className="badge badge-green">
                Preview: {formatDuration(encodedPreview, 'long')} · ৳{Number(kgPrice || 0).toLocaleString()}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowPkgModal(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={pkgSaving} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Save size={13} /> {pkgSaving ? 'Saving...' : editPkg ? 'Update' : 'Create'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
