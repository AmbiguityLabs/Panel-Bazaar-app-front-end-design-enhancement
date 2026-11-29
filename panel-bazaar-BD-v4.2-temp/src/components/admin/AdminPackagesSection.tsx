import React, { useMemo, useState } from 'react';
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
import { Field, Modal, PaginationBar, SortDir, SortTh, inp, sel } from './AdminShared';
import { Check, Database, Edit2, Layers, LayoutGrid, Plus, Save, Search, Table2, Trash2, X } from 'lucide-react';

interface AdminPackagesSectionProps {
  categories: Category[];
  products: Product[];
  packages: Package[];
  stockCounts: Record<string, number>;
  onQuickRestock: (packageId: string) => void;
  onInspectStock: (packageId: string) => void;
  onReload: () => void;
}

type PkgSortKey = 'product' | 'duration' | 'price' | 'stock';

export function AdminPackagesSection({
  categories,
  products,
  packages,
  stockCounts,
  onQuickRestock,
  onInspectStock,
  onReload,
}: AdminPackagesSectionProps) {
  const { showSuccess, showError } = useToast();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [prodFilter, setProdFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState<'all' | 'hours' | 'days'>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'healthy' | 'low' | 'out'>('all');
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [sortKey, setSortKey] = useState<PkgSortKey>('product');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editPkg, setEditPkg] = useState<Package | null>(null);
  const [kgProd, setKgProd] = useState('');
  const [kgUnit, setKgUnit] = useState<DurationUnit>('days');
  const [kgAmount, setKgAmount] = useState<number>(30);
  const [kgKeepRawCode, setKgKeepRawCode] = useState<number | null>(null);
  const [kgPrice, setKgPrice] = useState<number>(0);
  const [kgActive, setKgActive] = useState(true);
  const [pkgSaving, setPkgSaving] = useState(false);

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach(p => m.set(p.id, p));
    return m;
  }, [products]);

  const productsForCat = useMemo(() => {
    if (catFilter === 'all') return products;
    return products.filter(p => p.category === catFilter);
  }, [products, catFilter]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let hoursCount = 0;
    let outCount = 0;
    packages.forEach(pk => {
      if (pk.is_active) activeCount += 1;
      if (decodeDuration(pk.days).unit === 'hours') hoursCount += 1;
      if ((stockCounts[pk.id] ?? 0) === 0 && pk.is_active) outCount += 1;
    });
    return {
      total: packages.length,
      activeCount,
      hoursCount,
      daysCount: packages.length - hoursCount,
      outCount,
    };
  }, [packages, stockCounts]);

  const filteredPackages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter(pk => {
      const prod = productMap.get(pk.product_id);
      if (catFilter !== 'all' && prod?.category !== catFilter) return false;
      if (prodFilter !== 'all' && pk.product_id !== prodFilter) return false;
      const decoded = decodeDuration(pk.days);
      if (unitFilter === 'hours' && decoded.unit !== 'hours') return false;
      if (unitFilter === 'days' && decoded.unit !== 'days') return false;

      const avail = stockCounts[pk.id] ?? 0;
      if (stockFilter === 'healthy' && avail <= 5) return false;
      if (stockFilter === 'low' && (avail === 0 || avail > 5)) return false;
      if (stockFilter === 'out' && avail > 0) return false;

      if (!q) return true;
      return (
        (prod?.name || '').toLowerCase().includes(q) ||
        (prod?.category || '').toLowerCase().includes(q) ||
        formatDuration(pk.days, 'short').toLowerCase().includes(q) ||
        formatDuration(pk.days, 'long').toLowerCase().includes(q)
      );
    });
  }, [packages, productMap, catFilter, prodFilter, unitFilter, stockFilter, stockCounts, search]);

  const groupedByProduct = useMemo(() => {
    const groups = new Map<string, { product: Product; pkgs: Package[] }>();
    filteredPackages.forEach(pk => {
      const prod = productMap.get(pk.product_id);
      if (!prod) return;
      const entry = groups.get(prod.id) || { product: prod, pkgs: [] };
      entry.pkgs.push(pk);
      groups.set(prod.id, entry);
    });
    const arr = Array.from(groups.values());
    arr.forEach(g => g.pkgs.sort(comparePackageDuration));
    arr.sort((a, b) => (a.product.sort_order - b.product.sort_order) || a.product.name.localeCompare(b.product.name));
    return arr;
  }, [filteredPackages, productMap]);

  const sortedFlat = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filteredPackages].sort((a, b) => {
      const pa = productMap.get(a.product_id);
      const pb = productMap.get(b.product_id);
      if (sortKey === 'product') return (pa?.name || '').localeCompare(pb?.name || '') * dir;
      if (sortKey === 'duration') return comparePackageDuration(a, b) * dir;
      if (sortKey === 'price') return (Number(a.price) - Number(b.price)) * dir;
      return ((stockCounts[a.id] ?? 0) - (stockCounts[b.id] ?? 0)) * dir;
    });
  }, [filteredPackages, productMap, sortKey, sortDir, stockCounts]);

  const totalPages = Math.max(1, Math.ceil(sortedFlat.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedFlat = useMemo(
    () => sortedFlat.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [sortedFlat, safePage, pageSize],
  );

  const handleSort = (key: PkgSortKey) => {
    if (sortKey === key) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'stock' ? 'desc' : 'asc');
    }
  };

  const openAddPackage = (productId?: string) => {
    setEditPkg(null);
    setKgProd(productId || products[0]?.id || '');
    setKgUnit('days');
    setKgAmount(30);
    setKgKeepRawCode(null);
    setKgPrice(0);
    setKgActive(true);
    setShowModal(true);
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
    setShowModal(true);
  };

  const savePkg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kgProd) { showError('Select a product'); return; }
    if (!kgKeepRawCode && (!Number.isFinite(Number(kgAmount)) || Number(kgAmount) < 1)) {
      showError('Enter a duration of at least 1');
      return;
    }
    setPkgSaving(true);
    try {
      const encodedDays = kgKeepRawCode ?? encodeDuration(kgAmount, kgUnit);
      const pl = {
        product_id: kgProd,
        days: encodedDays,
        price: Number(kgPrice),
        is_active: kgActive,
      };
      if (editPkg) {
        const { error } = await supabase.from('packages').update(pl).eq('id', editPkg.id);
        if (error) throw error;
        showSuccess('Package updated');
      } else {
        const { error } = await supabase.from('packages').insert([pl]);
        if (error) throw error;
        showSuccess('Package created');
      }
      setShowModal(false);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to save package');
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
      showSuccess(`Price updated to ৳${nextPrice.toLocaleString()}`);
      setInlinePrices(prev => {
        const next = { ...prev };
        delete next[pk.id];
        return next;
      });
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to update price');
    } finally {
      setSavingPriceId(null);
    }
  };

  const togglePkg = async (pk: Package) => {
    const { error } = await supabase.from('packages').update({ is_active: !pk.is_active }).eq('id', pk.id);
    if (error) showError(error.message);
    else {
      showSuccess(`Package ${!pk.is_active ? 'activated' : 'disabled'}`);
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

  const encodedPreview = kgKeepRawCode ?? encodeDuration(kgAmount, kgUnit);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Summary Strip */}
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Plans</span>
          <span className="admin-summary-tile__val">{summary.total}</span>
          <span className="admin-summary-tile__meta">{summary.activeCount} active</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Hour Plans</span>
          <span className="admin-summary-tile__val">{summary.hoursCount}</span>
          <span className="admin-summary-tile__meta">Short-term passes</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Day Plans</span>
          <span className="admin-summary-tile__val">{summary.daysCount}</span>
          <span className="admin-summary-tile__meta">Multi-day &amp; monthly</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Empty Active Plans</span>
          <span className="admin-summary-tile__val" style={{ color: summary.outCount > 0 ? '#ef4444' : 'var(--accent)' }}>
            {summary.outCount}
          </span>
          <span className="admin-summary-tile__meta">Need restock</span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="admin-catalog-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', flex: '1 1 360px' }}>
            <div style={{ position: 'relative', flex: '1 1 200px' }}>
              <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)', pointerEvents: 'none' }} />
              <input
                style={{ ...inp, paddingLeft: '2.25rem', paddingRight: search ? '2.25rem' : '0.875rem' }}
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search product or duration (3h, 7d)..."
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

            <select
              style={{ ...sel, width: 'auto', minWidth: 150 }}
              value={catFilter}
              onChange={e => {
                setCatFilter(e.target.value);
                setProdFilter('all');
              }}
            >
              <option value="all">All Categories</option>
              {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>

            <select
              style={{ ...sel, width: 'auto', minWidth: 165 }}
              value={prodFilter}
              onChange={e => setProdFilter(e.target.value)}
            >
              <option value="all">All Products ({productsForCat.length})</option>
              {productsForCat.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div className="admin-segmented" role="group" aria-label="Package view mode">
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`admin-segmented__btn ${viewMode === 'grouped' ? 'active' : ''}`}
              >
                <LayoutGrid size={13} /> By Product
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`admin-segmented__btn ${viewMode === 'table' ? 'active' : ''}`}
              >
                <Table2 size={13} /> Table
              </button>
            </div>
            <button type="button" onClick={() => openAddPackage(prodFilter !== 'all' ? prodFilter : undefined)} className="btn-accent" style={{ fontSize: '0.76rem', padding: '0.55rem 1rem' }}>
              <Plus size={14} /> New Package
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {(['all', 'hours', 'days'] as const).map(u => (
              <button key={u} type="button" onClick={() => setUnitFilter(u)} className={`cat-pill ${unitFilter === u ? 'active' : ''}`}>
                {u === 'all' ? 'All Durations' : u === 'hours' ? 'Hours' : 'Days'}
              </button>
            ))}
            {(['all', 'healthy', 'low', 'out'] as const).map(st => (
              <button key={st} type="button" onClick={() => setStockFilter(st)} className={`cat-pill ${stockFilter === st ? 'active' : ''}`}>
                {st === 'all' ? 'All Stock' : st === 'healthy' ? 'In Stock (>5)' : st === 'low' ? 'Low (1-5)' : 'Out (0)'}
              </button>
            ))}
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-mute)' }}>
            {filteredPackages.length} packages
          </span>
        </div>
      </div>

      {/* Content */}
      {viewMode === 'grouped' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {groupedByProduct.map(({ product, pkgs }) => {
            const totalAvail = pkgs.reduce((s, pk) => s + (stockCounts[pk.id] ?? 0), 0);
            return (
              <div key={product.id} className="admin-surface-card">
                <div className="admin-surface-card__head" style={{ background: 'var(--bg-2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <Layers size={15} color="var(--accent)" />
                    <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text)' }}>{product.name}</span>
                    <span className="badge badge-dim">{product.category || 'Uncategorized'}</span>
                    <span className={`badge ${totalAvail > 0 ? 'badge-green' : 'badge-red'}`}>{totalAvail} stock</span>
                  </div>
                  <button type="button" onClick={() => openAddPackage(product.id)} className="btn-ghost" style={{ padding: '0.38rem 0.75rem', fontSize: '0.74rem' }}>
                    <Plus size={13} /> Add Tier
                  </button>
                </div>

                <div>
                  {pkgs.map(pk => {
                    const avail = stockCounts[pk.id] ?? 0;
                    const draft = inlinePrices[pk.id] ?? String(pk.price);
                    const isDirty = inlinePrices[pk.id] !== undefined && Number(inlinePrices[pk.id]) !== Number(pk.price);
                    return (
                      <div key={pk.id} className="admin-pkg-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)', minWidth: 96 }}>
                            {formatDuration(pk.days, 'long')}
                          </span>
                          <span className={`badge ${avail === 0 ? 'badge-red' : avail <= 5 ? 'badge-yellow' : 'badge-green'}`}>
                            {avail} in stock
                          </span>
                          <button type="button" onClick={() => togglePkg(pk)} className={`badge ${pk.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer' }}>
                            {pk.is_active ? 'Active' : 'Off'}
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-mute)' }}>৳</span>
                            <input
                              type="number"
                              min={0}
                              aria-label={`Price for ${product.name} ${formatDuration(pk.days, 'short')}`}
                              value={draft}
                              onChange={e => setInlinePrices(prev => ({ ...prev, [pk.id]: e.target.value }))}
                              style={{ ...inp, width: 92, padding: '0.36rem 0.55rem', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}
                            />
                            {isDirty && (
                              <button
                                type="button"
                                disabled={savingPriceId === pk.id}
                                onClick={() => saveInlinePrice(pk)}
                                className="btn-accent"
                                style={{ padding: '0.36rem 0.65rem', fontSize: '0.72rem' }}
                              >
                                <Check size={12} /> Save
                              </button>
                            )}
                          </div>

                          <button type="button" onClick={() => onQuickRestock(pk.id)} className="btn-accent" style={{ padding: '0.4rem 0.75rem', fontSize: '0.72rem' }}>
                            <Plus size={12} /> Restock
                          </button>
                          <button type="button" onClick={() => onInspectStock(pk.id)} className="btn-ghost" style={{ padding: '0.4rem 0.68rem', fontSize: '0.72rem' }}>
                            <Database size={12} /> Vault
                          </button>
                          <button type="button" onClick={() => openEditPackage(pk)} aria-label={`Edit ${formatDuration(pk.days, 'long')}`} style={{ width: 32, height: 32, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                            <Edit2 size={13} />
                          </button>
                          <button type="button" onClick={() => delPkg(pk)} aria-label={`Delete ${formatDuration(pk.days, 'long')}`} style={{ width: 32, height: 32, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {groupedByProduct.length === 0 && (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.84rem', background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 16 }}>
              No packages matched your filters.
            </div>
          )}
        </div>
      ) : (
        <div className="admin-surface-card">
          <div className="table-wrap" style={{ borderRadius: 0 }}>
            <table className="lumen-table" style={{ minWidth: 740 }}>
              <thead>
                <tr>
                  <SortTh label="Product" active={sortKey === 'product'} dir={sortDir} onClick={() => handleSort('product')} />
                  <th>Category</th>
                  <SortTh label="Duration" active={sortKey === 'duration'} dir={sortDir} onClick={() => handleSort('duration')} />
                  <SortTh label="Price" active={sortKey === 'price'} dir={sortDir} onClick={() => handleSort('price')} />
                  <SortTh label="Stock" active={sortKey === 'stock'} dir={sortDir} onClick={() => handleSort('stock')} />
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedFlat.map(pk => {
                  const prod = productMap.get(pk.product_id);
                  const avail = stockCounts[pk.id] ?? 0;
                  return (
                    <tr key={pk.id}>
                      <td style={{ fontWeight: 600, color: 'var(--text)' }}>{prod?.name || '—'}</td>
                      <td><span className="badge badge-dim">{prod?.category || 'Uncategorized'}</span></td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{formatDuration(pk.days, 'long')}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent)' }}>৳{Number(pk.price).toLocaleString()}</td>
                      <td><span className={`badge ${avail === 0 ? 'badge-red' : avail <= 5 ? 'badge-yellow' : 'badge-green'}`}>{avail}</span></td>
                      <td>
                        <button type="button" onClick={() => togglePkg(pk)} className={`badge ${pk.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer' }}>
                          {pk.is_active ? 'Active' : 'Off'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                          <button type="button" onClick={() => onQuickRestock(pk.id)} className="btn-accent" style={{ padding: '0.35rem 0.65rem', fontSize: '0.7rem' }}>
                            <Plus size={12} /> Restock
                          </button>
                          <button type="button" onClick={() => openEditPackage(pk)} aria-label="Edit package" style={{ width: 30, height: 30, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                            <Edit2 size={13} />
                          </button>
                          <button type="button" onClick={() => delPkg(pk)} aria-label="Delete package" style={{ width: 30, height: 30, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {pagedFlat.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-mute)' }}>No packages matched.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={safePage}
            pageSize={pageSize}
            totalItems={sortedFlat.length}
            onPageChange={setPage}
            onPageSizeChange={n => { setPageSize(n); setPage(0); }}
          />
        </div>
      )}

      {/* Package Editor Modal */}
      {showModal && (
        <Modal title={editPkg ? 'Edit Package' : 'Add Package'} onClose={() => setShowModal(false)}>
          <form onSubmit={savePkg} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Product">
              <select style={sel} value={kgProd} onChange={e => setKgProd(e.target.value)}>
                {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.category})</option>)}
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
                    <button
                      type="button"
                      onClick={() => { setKgUnit('hours'); if (!HOUR_DURATION_PRESETS.includes(kgAmount as any)) setKgAmount(3); }}
                      className={`admin-segmented__btn ${kgUnit === 'hours' ? 'active' : ''}`}
                    >
                      Hours
                    </button>
                    <button
                      type="button"
                      onClick={() => { setKgUnit('days'); if (!DAY_DURATION_PRESETS.includes(kgAmount as any)) setKgAmount(7); }}
                      className={`admin-segmented__btn ${kgUnit === 'days' ? 'active' : ''}`}
                    >
                      Days
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {(kgUnit === 'hours' ? HOUR_DURATION_PRESETS : DAY_DURATION_PRESETS).map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setKgAmount(preset)}
                      className={`cat-pill ${kgAmount === preset ? 'active' : ''}`}
                    >
                      {preset}{kgUnit === 'hours' ? 'h' : 'd'}
                    </button>
                  ))}
                </div>

                <Field label={`Duration (${kgUnit})`}>
                  <input
                    style={inp}
                    type="number"
                    min={1}
                    max={9999}
                    value={kgAmount}
                    onChange={e => setKgAmount(Number(e.target.value))}
                    required
                  />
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
              <button type="button" onClick={() => setShowModal(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={pkgSaving} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Save size={13} /> {pkgSaving ? 'Saving...' : editPkg ? 'Save Package' : 'Create Package'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
