import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { comparePackageDuration, formatDuration } from '../../lib/duration';
import { Category, Package, Product } from '../../types';
import { Field, Modal, PaginationBar, SortDir, SortTh, inp, sel, ta } from './AdminShared';
import { QuickRestockRequest, StockFocusRequest } from './adminTypes';
import {
  Check, Copy, Database, Eye, EyeOff, Layers, LayoutGrid, Plus, Search, Table2, Tag, Trash2, X,
} from 'lucide-react';

interface AdminStockSectionProps {
  categories: Category[];
  products: Product[];
  packages: Package[];
  stockCounts: Record<string, number>;
  availableCount: number;
  soldCount: number;
  reloadTrigger: number;
  quickRestockTarget?: QuickRestockRequest | null;
  stockFocus?: StockFocusRequest | null;
  onReload: () => void;
}

type StockSortField = 'key_value' | 'package_id' | 'item_type' | 'is_sold' | 'created_at';

export function AdminStockSection({
  categories,
  products,
  packages,
  stockCounts,
  availableCount,
  soldCount,
  reloadTrigger,
  quickRestockTarget,
  stockFocus,
  onReload,
}: AdminStockSectionProps) {
  const { showSuccess, showError } = useToast();
  const showErrorRef = React.useRef(showError);
  showErrorRef.current = showError;

  const [viewMode, setViewMode] = useState<'matrix' | 'vault'>('matrix');

  // Shared / Cascading filters
  const [catFilter, setCatFilter] = useState('all');
  const [prodFilter, setProdFilter] = useState('all');
  const [pkgFilter, setPkgFilter] = useState('all');

  // Matrix specific
  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixHealth, setMatrixHealth] = useState<'all' | 'out' | 'low' | 'healthy'>('all');

  // Vault specific (server paginated)
  const [items, setItems] = useState<any[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [statusFilter, setStatusFilter] = useState<'all' | 'free' | 'sold'>('free');
  const [typeFilter, setTypeFilter] = useState<'all' | 'key' | 'credential' | 'custom'>('all');
  const [vaultSearch, setVaultSearch] = useState('');
  const [sortField, setSortField] = useState<StockSortField>('created_at');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Restock modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [skPkg, setSkPkg] = useState('');
  const [skType, setSkType] = useState<'key' | 'credential' | 'custom'>('key');
  const [skKey, setSkKey] = useState('');
  const [skUser, setSkUser] = useState('');
  const [skPass, setSkPass] = useState('');
  const [skBulk, setSkBulk] = useState('');
  const [skBulkMode, setSkBulkMode] = useState(true);
  const [savingStock, setSavingStock] = useState(false);

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach(p => m.set(p.id, p));
    return m;
  }, [products]);

  const packageMap = useMemo(() => {
    const m = new Map<string, Package>();
    packages.forEach(pk => m.set(pk.id, pk));
    return m;
  }, [packages]);

  useEffect(() => {
    if (!stockFocus) return;
    if (stockFocus.categoryName) setCatFilter(stockFocus.categoryName);
    else if (stockFocus.packageId || stockFocus.productId) setCatFilter('all');

    if (stockFocus.productId) setProdFilter(stockFocus.productId);
    else setProdFilter('all');

    if (stockFocus.packageId) {
      const pk = packageMap.get(stockFocus.packageId);
      const prod = pk ? productMap.get(pk.product_id) : undefined;
      if (prod?.category) setCatFilter(prod.category);
      if (prod?.id) setProdFilter(prod.id);
      setPkgFilter(stockFocus.packageId);
    } else {
      setPkgFilter('all');
    }

    if (stockFocus.view) setViewMode(stockFocus.view);
  }, [stockFocus, packageMap, productMap]);

  useEffect(() => {
    if (!quickRestockTarget?.packageId) return;
    const pk = packageMap.get(quickRestockTarget.packageId);
    const prod = pk ? productMap.get(pk.product_id) : undefined;
    if (prod?.category) setCatFilter(prod.category);
    if (prod?.id) setProdFilter(prod.id);
    setPkgFilter(quickRestockTarget.packageId);
    setSkPkg(quickRestockTarget.packageId);
    setSkType('key');
    setSkKey('');
    setSkUser('');
    setSkPass('');
    setSkBulk('');
    setSkBulkMode(true);
    setShowStockModal(true);
  }, [quickRestockTarget, packageMap, productMap]);

  const stockHealthSummary = useMemo(() => {
    let outPkgs = 0;
    let lowPkgs = 0;
    packages.forEach(pk => {
      if (!pk.is_active) return;
      const prod = productMap.get(pk.product_id);
      if (!prod?.is_active) return;
      const avail = stockCounts[pk.id] ?? 0;
      if (avail === 0) outPkgs += 1;
      else if (avail <= 5) lowPkgs += 1;
    });
    return { outPkgs, lowPkgs };
  }, [packages, productMap, stockCounts]);

  const filteredProductsForSelect = useMemo(() => {
    if (catFilter === 'all') return products;
    return products.filter(p => p.category === catFilter);
  }, [products, catFilter]);

  const filteredPackagesForSelect = useMemo(() => {
    const allowedProds = new Set(
      filteredProductsForSelect
        .filter(p => prodFilter === 'all' || p.id === prodFilter)
        .map(p => p.id),
    );
    return [...packages]
      .filter(pk => allowedProds.has(pk.product_id))
      .sort(comparePackageDuration);
  }, [packages, filteredProductsForSelect, prodFilter]);

  const matrixGroups = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    const pkgsByProd = new Map<string, Package[]>();
    packages.forEach(pk => {
      const list = pkgsByProd.get(pk.product_id) || [];
      list.push(pk);
      pkgsByProd.set(pk.product_id, list);
    });
    pkgsByProd.forEach(arr => arr.sort(comparePackageDuration));

    const catOrder = new Map<string, number>();
    categories.forEach((c, idx) => catOrder.set(c.name, c.sort_order ?? idx));

    const byCategory = new Map<string, { categoryName: string; products: { product: Product; pkgs: Package[]; totalAvail: number }[] }>();

    products.forEach(prod => {
      const catName = prod.category || 'Uncategorized';
      if (catFilter !== 'all' && catName !== catFilter) return;
      if (prodFilter !== 'all' && prod.id !== prodFilter) return;

      const rawPkgs = pkgsByProd.get(prod.id) || [];
      const matchingPkgs = rawPkgs.filter(pk => {
        const avail = stockCounts[pk.id] ?? 0;
        if (matrixHealth === 'out' && avail > 0) return false;
        if (matrixHealth === 'low' && (avail === 0 || avail > 5)) return false;
        if (matrixHealth === 'healthy' && avail <= 5) return false;
        if (!q) return true;
        return (
          prod.name.toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q) ||
          formatDuration(pk.days, 'short').toLowerCase().includes(q) ||
          formatDuration(pk.days, 'long').toLowerCase().includes(q)
        );
      });

      const matchesProductName = !q || prod.name.toLowerCase().includes(q) || catName.toLowerCase().includes(q);
      const pkgsToShow = matchingPkgs.length > 0 ? matchingPkgs : (matrixHealth === 'all' && matchesProductName ? rawPkgs : []);
      if (pkgsToShow.length === 0 && !(matrixHealth === 'all' && matchesProductName && rawPkgs.length === 0)) {
        return;
      }

      const totalAvail = rawPkgs.reduce((s, pk) => s + (stockCounts[pk.id] ?? 0), 0);
      const bucket = byCategory.get(catName) || { categoryName: catName, products: [] };
      bucket.products.push({ product: prod, pkgs: pkgsToShow, totalAvail });
      byCategory.set(catName, bucket);
    });

    const groups = Array.from(byCategory.values());
    groups.forEach(g => g.products.sort((a, b) => (a.product.sort_order - b.product.sort_order) || a.product.name.localeCompare(b.product.name)));
    groups.sort((a, b) => (catOrder.get(a.categoryName) ?? 9999) - (catOrder.get(b.categoryName) ?? 9999));
    return groups;
  }, [categories, products, packages, stockCounts, catFilter, prodFilter, matrixSearch, matrixHealth]);

  useEffect(() => {
    setPage(0);
    setSelectedIds([]);
  }, [statusFilter, typeFilter, catFilter, prodFilter, pkgFilter, vaultSearch, pageSize, sortField, sortDir]);

  useEffect(() => {
    if (viewMode !== 'vault') return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        let scopedPkgIds: string[] | null = null;
        if (pkgFilter !== 'all') {
          scopedPkgIds = [pkgFilter];
        } else if (catFilter !== 'all' || prodFilter !== 'all') {
          scopedPkgIds = filteredPackagesForSelect.map(pk => pk.id);
        }

        if (scopedPkgIds !== null && scopedPkgIds.length === 0) {
          if (!cancelled) {
            setItems([]);
            setTotalFiltered(0);
            setLoading(false);
          }
          return;
        }

        let q = supabase
          .from('stock_items')
          .select('*, packages:package_id(days, price, products:product_id(name, category))', { count: 'exact' })
          .order(sortField, { ascending: sortDir === 'asc' });

        if (statusFilter === 'free') q = q.eq('is_sold', false);
        else if (statusFilter === 'sold') q = q.eq('is_sold', true);

        if (typeFilter !== 'all') q = q.eq('item_type', typeFilter);

        if (scopedPkgIds !== null) {
          if (scopedPkgIds.length === 1) q = q.eq('package_id', scopedPkgIds[0]);
          else q = q.in('package_id', scopedPkgIds);
        }

        const term = vaultSearch.trim();
        if (term) {
          const safe = term.replace(/[,()]/g, '');
          if (safe) q = q.or(`key_value.ilike.%${safe}%,username.ilike.%${safe}%`);
        }

        const from = page * pageSize;
        const { data, count, error } = await q.range(from, from + pageSize - 1);
        if (error) throw error;
        if (!cancelled) {
          setItems(data || []);
          setTotalFiltered(count || 0);
        }
      } catch (e: any) {
        if (!cancelled) showErrorRef.current(e.message || 'Failed to load stock vault');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [viewMode, page, pageSize, statusFilter, typeFilter, catFilter, prodFilter, pkgFilter, filteredPackagesForSelect, vaultSearch, sortField, sortDir, reloadTrigger]);

  const handleSort = (field: StockSortField) => {
    if (sortField === field) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir(field === 'created_at' ? 'desc' : 'asc');
    }
  };

  const openRestockModal = (packageId?: string) => {
    const fallbackPkg = packageId || (pkgFilter !== 'all' ? pkgFilter : filteredPackagesForSelect[0]?.id || packages[0]?.id || '');
    setSkPkg(fallbackPkg);
    setSkType('key');
    setSkKey('');
    setSkUser('');
    setSkPass('');
    setSkBulk('');
    setSkBulkMode(true);
    setShowStockModal(true);
  };

  const openPackageInVault = (prod: Product, pkgId: string) => {
    setCatFilter(prod.category || 'all');
    setProdFilter(prod.id);
    setPkgFilter(pkgId);
    setViewMode('vault');
  };

  const parsedBulkInfo = useMemo(() => {
    const rawLines = skBulk.split('\n').map(l => l.trim()).filter(Boolean);
    const seen = new Set<string>();
    let duplicates = 0;
    rawLines.forEach(line => {
      if (seen.has(line)) duplicates += 1;
      seen.add(line);
    });
    return { total: rawLines.length, unique: seen.size, duplicates };
  }, [skBulk]);

  const saveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skPkg) { showError('Select a package'); return; }
    setSavingStock(true);
    try {
      if (skBulkMode) {
        const lines = skBulk.split('\n').map(l => l.trim()).filter(Boolean);
        if (!lines.length) { showError('Paste at least one stock line'); setSavingStock(false); return; }
        const ins = lines.map(v => {
          if (skType === 'credential') {
            const sep = v.includes(':') ? ':' : /\s+/;
            const parts = v.split(sep);
            return {
              package_id: skPkg,
              item_type: skType,
              username: parts[0] || '',
              password: parts.slice(1).join(':') || '',
              is_sold: false,
            };
          }
          return { package_id: skPkg, item_type: skType, key_value: v, is_sold: false };
        });
        const { error } = await supabase.from('stock_items').insert(ins);
        if (error) throw error;
        showSuccess(`Inserted ${lines.length} stock item${lines.length > 1 ? 's' : ''}`);
      } else {
        const pl: any = { package_id: skPkg, item_type: skType, is_sold: false };
        if (skType === 'credential') {
          if (!skUser.trim() || !skPass.trim()) { showError('Username and password required'); setSavingStock(false); return; }
          pl.username = skUser.trim();
          pl.password = skPass.trim();
        } else {
          if (!skKey.trim()) { showError('Key value required'); setSavingStock(false); return; }
          pl.key_value = skKey.trim();
        }
        const { error } = await supabase.from('stock_items').insert([pl]);
        if (error) throw error;
        showSuccess('Stock item added');
      }
      setShowStockModal(false);
      setSkKey('');
      setSkUser('');
      setSkPass('');
      setSkBulk('');
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to insert stock');
    } finally {
      setSavingStock(false);
    }
  };

  const handleCopy = (id: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedId(id);
    showSuccess('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const toggleReveal = (id: string) => {
    setRevealedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const delStock = async (id: string) => {
    if (!confirm('Delete this unused stock item?')) return;
    const { error } = await supabase.from('stock_items').delete().eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess('Stock item deleted');
      onReload();
    }
  };

  const runBulkDelete = async () => {
    const deletable = items.filter(i => selectedIds.includes(i.id) && !i.is_sold).map(i => i.id);
    if (deletable.length === 0) {
      showError('Only unsold stock items can be deleted');
      return;
    }
    if (!confirm(`Delete ${deletable.length} selected unsold stock item(s)?`)) return;
    setBulkDeleting(true);
    try {
      const { error } = await supabase.from('stock_items').delete().in('id', deletable);
      if (error) throw error;
      showSuccess(`Deleted ${deletable.length} item(s)`);
      setSelectedIds([]);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Bulk delete failed');
    } finally {
      setBulkDeleting(false);
    }
  };

  const freeRows = items.filter(i => !i.is_sold);
  const allFreeSelected = freeRows.length > 0 && freeRows.every(i => selectedIds.includes(i.id));
  const toggleSelectAllFree = () => {
    if (allFreeSelected) {
      const freeSet = new Set(freeRows.map(i => i.id));
      setSelectedIds(prev => prev.filter(id => !freeSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...freeRows.map(i => i.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const maskValue = (val: string) => {
    if (val.length <= 8) return '••••••••';
    return `${val.slice(0, 4)}••••${val.slice(-4)}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Stock Summary Strip */}
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Available Stock</span>
          <span className="admin-summary-tile__val" style={{ color: 'var(--accent)' }}>{availableCount.toLocaleString()}</span>
          <span className="admin-summary-tile__meta">Ready for delivery</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Sold &amp; Delivered</span>
          <span className="admin-summary-tile__val">{soldCount.toLocaleString()}</span>
          <span className="admin-summary-tile__meta">Historical fulfilled</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Out of Stock Plans</span>
          <span className="admin-summary-tile__val" style={{ color: stockHealthSummary.outPkgs > 0 ? '#ef4444' : 'var(--accent)' }}>
            {stockHealthSummary.outPkgs}
          </span>
          <span className="admin-summary-tile__meta">Active plans at 0</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Low Stock Plans</span>
          <span className="admin-summary-tile__val" style={{ color: stockHealthSummary.lowPkgs > 0 ? '#f59e0b' : 'var(--accent)' }}>
            {stockHealthSummary.lowPkgs}
          </span>
          <span className="admin-summary-tile__meta">1–5 keys remaining</span>
        </div>
      </div>

      {/* Mode Switch & Cascading Filters */}
      <div className="admin-catalog-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div className="admin-segmented" role="group" aria-label="Stock view mode">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`admin-segmented__btn ${viewMode === 'matrix' ? 'active' : ''}`}
            >
              <LayoutGrid size={13} /> By Product &amp; Package
            </button>
            <button
              type="button"
              onClick={() => setViewMode('vault')}
              className={`admin-segmented__btn ${viewMode === 'vault' ? 'active' : ''}`}
            >
              <Table2 size={13} /> Key &amp; Credential Vault
            </button>
          </div>

          <button type="button" onClick={() => openRestockModal()} className="btn-accent" style={{ fontSize: '0.76rem', padding: '0.55rem 1rem' }}>
            <Plus size={14} /> Add / Restock Keys
          </button>
        </div>

        {/* Category Pills */}
        <div style={{ display: 'flex', gap: '0.45rem', overflowX: 'auto', paddingBottom: 2 }} className="scrollbar-none">
          <button
            type="button"
            onClick={() => { setCatFilter('all'); setProdFilter('all'); setPkgFilter('all'); }}
            className={`cat-pill ${catFilter === 'all' ? 'active' : ''}`}
          >
            All Categories
          </button>
          {categories.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => { setCatFilter(c.name); setProdFilter('all'); setPkgFilter('all'); }}
              className={`cat-pill ${catFilter === c.name ? 'active' : ''}`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {viewMode === 'matrix' ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', flex: '1 1 300px' }}>
              <div style={{ position: 'relative', flex: '1 1 200px' }}>
                <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)', pointerEvents: 'none' }} />
                <input
                  style={{ ...inp, paddingLeft: '2.25rem', paddingRight: matrixSearch ? '2.25rem' : '0.875rem' }}
                  type="text"
                  value={matrixSearch}
                  onChange={e => setMatrixSearch(e.target.value)}
                  placeholder="Filter product or duration (e.g. 3d, 30d)..."
                />
                {matrixSearch && (
                  <button type="button" onClick={() => setMatrixSearch('')} aria-label="Clear search" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', padding: 4, cursor: 'pointer', color: 'var(--text-mute)', display: 'flex', alignItems: 'center' }}>
                    <X size={14} />
                  </button>
                )}
              </div>
              <select
                style={{ ...sel, width: 'auto', minWidth: 165 }}
                value={prodFilter}
                onChange={e => setProdFilter(e.target.value)}
              >
                <option value="all">All Products ({filteredProductsForSelect.length})</option>
                {filteredProductsForSelect.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {([
                { key: 'all', label: 'All' },
                { key: 'out', label: 'Out (0)' },
                { key: 'low', label: 'Low (1-5)' },
                { key: 'healthy', label: 'Healthy (>5)' },
              ] as const).map(f => (
                <button key={f.key} type="button" onClick={() => setMatrixHealth(f.key)} className={`cat-pill ${matrixHealth === f.key ? 'active' : ''}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
              <div style={{ position: 'relative', flex: '1 1 200px' }}>
                <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)', pointerEvents: 'none' }} />
                <input
                  style={{ ...inp, paddingLeft: '2.25rem' }}
                  type="text"
                  value={vaultSearch}
                  onChange={e => setVaultSearch(e.target.value)}
                  placeholder="Search key or username..."
                />
              </div>

              <select
                style={{ ...sel, flex: '1 1 160px' }}
                value={prodFilter}
                onChange={e => { setProdFilter(e.target.value); setPkgFilter('all'); }}
              >
                <option value="all">All Products ({filteredProductsForSelect.length})</option>
                {filteredProductsForSelect.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>

              <select
                style={{ ...sel, flex: '1 1 180px' }}
                value={pkgFilter}
                onChange={e => setPkgFilter(e.target.value)}
              >
                <option value="all">All Packages ({filteredPackagesForSelect.length})</option>
                {filteredPackagesForSelect.map(pk => {
                  const prod = productMap.get(pk.product_id);
                  return (
                    <option key={pk.id} value={pk.id}>
                      {prod?.name || 'Product'} · {formatDuration(pk.days, 'short')} ({stockCounts[pk.id] ?? 0})
                    </option>
                  );
                })}
              </select>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {(['free', 'sold', 'all'] as const).map(st => (
                  <button key={st} type="button" onClick={() => setStatusFilter(st)} className={`cat-pill ${statusFilter === st ? 'active' : ''}`}>
                    {st === 'free' ? 'Available' : st === 'sold' ? 'Sold' : 'All'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {(['all', 'key', 'credential', 'custom'] as const).map(tp => (
                  <button key={tp} type="button" onClick={() => setTypeFilter(tp)} className={`cat-pill ${typeFilter === tp ? 'active' : ''}`}>
                    {tp === 'all' ? 'All Types' : tp === 'key' ? 'Keys' : tp === 'credential' ? 'Logins' : 'Custom'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* View 1: Flat Category Sections -> Clean Product Cards -> Spacious Package Slots */}
      {viewMode === 'matrix' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {matrixGroups.map(group => {
            const catStock = group.products.reduce((s, p) => s + p.totalAvail, 0);
            return (
              <section key={group.categoryName} className="admin-stock-category-block">
                <div className="admin-stock-category-heading">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <Tag size={15} color="var(--accent)" />
                    <h2 style={{ margin: 0, fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>{group.categoryName}</h2>
                    <span className="badge badge-dim">{group.products.length} products</span>
                  </div>
                  <span className={`badge ${catStock > 0 ? 'badge-green' : 'badge-red'}`}>
                    {catStock} available
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                  {group.products.map(({ product, pkgs, totalAvail }) => (
                    <div key={product.id} className="admin-surface-card">
                      <div className="admin-surface-card__head" style={{ background: 'var(--bg-2)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                          <Layers size={15} color="var(--accent)" />
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text)' }}>{product.name}</span>
                          {!product.is_active && <span className="badge badge-dim">Hidden</span>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className={`badge ${totalAvail === 0 ? 'badge-red' : totalAvail <= 5 ? 'badge-yellow' : 'badge-green'}`}>
                            {totalAvail} stock
                          </span>
                          <button
                            type="button"
                            onClick={() => { setCatFilter(group.categoryName); setProdFilter(product.id); setPkgFilter('all'); setViewMode('vault'); }}
                            className="btn-ghost"
                            style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem' }}
                          >
                            <Database size={12} /> Vault
                          </button>
                        </div>
                      </div>

                      <div style={{ padding: '1rem 1.15rem' }}>
                        {pkgs.length > 0 ? (
                          <div className="admin-pkg-slots">
                            {pkgs.map(pk => {
                              const avail = stockCounts[pk.id] ?? 0;
                              const slotStateClass = avail === 0 ? 'admin-pkg-slot--out' : avail <= 5 ? 'admin-pkg-slot--low' : '';
                              return (
                                <div key={pk.id} className={`admin-pkg-slot ${slotStateClass}`}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                    <div>
                                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)' }}>
                                        {formatDuration(pk.days, 'long')}
                                      </div>
                                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-mute)', marginTop: 2 }}>
                                        ৳{Number(pk.price).toLocaleString()} {!pk.is_active ? '· Off' : ''}
                                      </div>
                                    </div>
                                    <span className={`badge ${avail === 0 ? 'badge-red' : avail <= 5 ? 'badge-yellow' : 'badge-green'}`}>
                                      {avail === 0 ? 'Out (0)' : `${avail} free`}
                                    </span>
                                  </div>

                                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: 'auto' }}>
                                    <button
                                      type="button"
                                      onClick={() => openRestockModal(pk.id)}
                                      className="btn-accent"
                                      style={{ flex: 1, padding: '0.44rem 0.65rem', fontSize: '0.72rem' }}
                                    >
                                      <Plus size={12} /> Restock
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openPackageInVault(product, pk.id)}
                                      className="btn-ghost"
                                      style={{ padding: '0.44rem 0.65rem', fontSize: '0.72rem' }}
                                      title="Browse keys in vault"
                                      aria-label={`Browse ${product.name} ${formatDuration(pk.days, 'short')} keys`}
                                    >
                                      <Eye size={13} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-mute)' }}>
                            No packages configured for this product yet.
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {matrixGroups.length === 0 && (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.84rem', background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 16 }}>
              No stock slots matched your filters.
            </div>
          )}
        </div>
      )}

      {/* View 2: Granular Key & Credential Vault */}
      {viewMode === 'vault' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {selectedIds.length > 0 && (
            <div className="admin-bulk-bar">
              <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--accent)' }}>
                {selectedIds.length} unused item(s) selected
              </span>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <button type="button" disabled={bulkDeleting} onClick={runBulkDelete} className="btn-ghost" style={{ padding: '0.38rem 0.75rem', fontSize: '0.74rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)' }}>
                  <Trash2 size={13} /> {bulkDeleting ? 'Deleting...' : 'Delete Selected'}
                </button>
                <button type="button" onClick={() => setSelectedIds([])} className="btn-ghost" style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem' }}>
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className="admin-surface-card">
            <div className="table-wrap" style={{ borderRadius: 0 }}>
              <table className="lumen-table" style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th style={{ width: 42 }}>
                      <input
                        type="checkbox"
                        checked={allFreeSelected}
                        onChange={toggleSelectAllFree}
                        aria-label="Select all unused items on page"
                        style={{ width: 15, height: 15, accentColor: 'var(--accent)', cursor: 'pointer' }}
                      />
                    </th>
                    <SortTh label="Code / Credential" active={sortField === 'key_value'} dir={sortDir} onClick={() => handleSort('key_value')} />
                    <SortTh label="Product & Plan" active={sortField === 'package_id'} dir={sortDir} onClick={() => handleSort('package_id')} />
                    <SortTh label="Type" active={sortField === 'item_type'} dir={sortDir} onClick={() => handleSort('item_type')} />
                    <SortTh label="Status" active={sortField === 'is_sold'} dir={sortDir} onClick={() => handleSort('is_sold')} />
                    <SortTh label="Added" active={sortField === 'created_at'} dir={sortDir} onClick={() => handleSort('created_at')} />
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-mute)' }}>Loading stock vault…</td>
                    </tr>
                  )}
                  {!loading && items.map((s: any) => {
                    const pkg = s.packages;
                    const val = s.item_type === 'credential' ? `${s.username || ''}:${s.password || ''}` : (s.key_value || '—');
                    const isCopied = copiedId === s.id;
                    const isRevealed = revealedIds.has(s.id);
                    const checked = selectedIds.includes(s.id);
                    return (
                      <tr key={s.id}>
                        <td>
                          {!s.is_sold ? (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => setSelectedIds(prev => (prev.includes(s.id) ? prev.filter(x => x !== s.id) : [...prev, s.id]))}
                              aria-label="Select unused stock item"
                              style={{ width: 15, height: 15, accentColor: 'var(--accent)', cursor: 'pointer' }}
                            />
                          ) : null}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--accent)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {isRevealed ? val : maskValue(val)}
                        </td>
                        <td style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text)' }}>{pkg?.products?.name || '—'}</span>
                          {pkg?.days ? ` · ${formatDuration(pkg.days, 'short')}` : ''}
                          {pkg?.products?.category ? <span className="badge badge-dim" style={{ marginLeft: 8 }}>{pkg.products.category}</span> : null}
                        </td>
                        <td><span className="badge badge-dim">{s.item_type}</span></td>
                        <td><span className={`badge ${s.is_sold ? 'badge-red' : 'badge-green'}`}>{s.is_sold ? 'Sold' : 'Free'}</span></td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-mute)', whiteSpace: 'nowrap' }}>
                          {new Date(s.created_at).toLocaleDateString()}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={() => toggleReveal(s.id)}
                              title={isRevealed ? 'Hide value' : 'Reveal value'}
                              aria-label={isRevealed ? 'Hide value' : 'Reveal value'}
                              style={{ width: 30, height: 30, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}
                            >
                              {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(s.id, val)}
                              title="Copy value"
                              aria-label="Copy value"
                              style={{ width: 30, height: 30, background: isCopied ? 'var(--accent-s)' : 'var(--glass)', border: `1px solid ${isCopied ? 'var(--accent-g)' : 'var(--line-2)'}`, borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: isCopied ? 'var(--accent)' : 'var(--text-dim)' }}
                            >
                              {isCopied ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                            {!s.is_sold && (
                              <button
                                type="button"
                                onClick={() => delStock(s.id)}
                                title="Delete unused item"
                                aria-label="Delete unused item"
                                style={{ width: 30, height: 30, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && items.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-mute)' }}>No stock items matched.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={page}
              pageSize={pageSize}
              totalItems={totalFiltered}
              onPageChange={setPage}
              onPageSizeChange={n => { setPageSize(n); setPage(0); }}
            />
          </div>
        </div>
      )}

      {/* Smart Restock Modal */}
      {showStockModal && (
        <Modal title="Add Stock Inventory" maxWidth={560} onClose={() => setShowStockModal(false)}>
          <form onSubmit={saveStock} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Target Package">
              <select style={sel} value={skPkg} onChange={e => setSkPkg(e.target.value)} required>
                {[...packages].sort(comparePackageDuration).map(pk => {
                  const prod = productMap.get(pk.product_id);
                  return (
                    <option key={pk.id} value={pk.id}>
                      {prod?.category ? `[${prod.category}] ` : ''}{prod?.name || 'Product'} · {formatDuration(pk.days, 'short')} · ৳{pk.price} ({stockCounts[pk.id] ?? 0} in stock)
                    </option>
                  );
                })}
              </select>
            </Field>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="admin-segmented" role="group" aria-label="Stock item type">
                {(['key', 'credential', 'custom'] as const).map(tp => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setSkType(tp)}
                    className={`admin-segmented__btn ${skType === tp ? 'active' : ''}`}
                  >
                    {tp === 'key' ? 'License Key' : tp === 'credential' ? 'Credentials' : 'Custom'}
                  </button>
                ))}
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={skBulkMode}
                  onChange={e => setSkBulkMode(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
                />
                Bulk paste (one per line)
              </label>
            </div>

            {skBulkMode ? (
              <Field label={skType === 'credential' ? 'Credentials (user:pass per line)' : 'Values (one per line)'}>
                <textarea
                  style={{ ...ta, minHeight: 135, fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}
                  value={skBulk}
                  onChange={e => setSkBulk(e.target.value)}
                  placeholder={skType === 'credential' ? 'user1:pass1\nuser2:pass2' : 'KEY-XXXX-0001\nKEY-XXXX-0002'}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-mute)', marginTop: 2 }}>
                  <span>{parsedBulkInfo.total} line(s) ready</span>
                  {parsedBulkInfo.duplicates > 0 && (
                    <span style={{ color: '#f59e0b' }}>{parsedBulkInfo.duplicates} duplicate line(s) detected</span>
                  )}
                </div>
              </Field>
            ) : skType === 'credential' ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <Field label="Username">
                  <input style={inp} type="text" value={skUser} onChange={e => setSkUser(e.target.value)} required />
                </Field>
                <Field label="Password">
                  <input style={inp} type="text" value={skPass} onChange={e => setSkPass(e.target.value)} required />
                </Field>
              </div>
            ) : (
              <Field label={skType === 'custom' ? 'Custom Content' : 'License Key'}>
                <input style={inp} type="text" value={skKey} onChange={e => setSkKey(e.target.value)} placeholder="XXXX-XXXX-XXXX" required />
              </Field>
            )}

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowStockModal(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>
                Cancel
              </button>
              <button type="submit" disabled={savingStock} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Plus size={13} /> {savingStock ? 'Adding...' : 'Add Stock'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
