import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { Category, Package, Product } from '../../types';
import { Field, Modal, inp } from './AdminShared';
import { Database, Edit2, Layers, Plus, Save, Search, Tag, Trash2, X } from 'lucide-react';

interface AdminCategoriesSectionProps {
  categories: Category[];
  products: Product[];
  packages: Package[];
  stockCounts: Record<string, number>;
  onOpenCategoryProducts: (categoryName: string) => void;
  onOpenCategoryStock: (categoryName: string) => void;
  onReload: () => void;
}

export function AdminCategoriesSection({
  categories,
  products,
  packages,
  stockCounts,
  onOpenCategoryProducts,
  onOpenCategoryStock,
  onReload,
}: AdminCategoriesSectionProps) {
  const { showSuccess, showError } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'off'>('all');

  const [showModal, setShowModal] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catSort, setCatSort] = useState(0);
  const [catActive, setCatActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const metricsByCategory = useMemo(() => {
    const map: Record<
      string,
      {
        productsCount: number;
        activeProductsCount: number;
        packagesCount: number;
        totalStock: number;
        outOfStockPkgs: number;
        lowStockPkgs: number;
      }
    > = {};

    const pkgByProduct = new Map<string, Package[]>();
    packages.forEach(pk => {
      const arr = pkgByProduct.get(pk.product_id) || [];
      arr.push(pk);
      pkgByProduct.set(pk.product_id, arr);
    });

    categories.forEach(cat => {
      const catProds = products.filter(
        p => p.category_id === cat.id || p.category === cat.name,
      );
      let packagesCount = 0;
      let totalStock = 0;
      let outOfStockPkgs = 0;
      let lowStockPkgs = 0;

      catProds.forEach(prod => {
        const pkgs = pkgByProduct.get(prod.id) || [];
        packagesCount += pkgs.length;
        pkgs.forEach(pk => {
          const avail = stockCounts[pk.id] ?? 0;
          totalStock += avail;
          if (pk.is_active && prod.is_active) {
            if (avail === 0) outOfStockPkgs += 1;
            else if (avail <= 5) lowStockPkgs += 1;
          }
        });
      });

      map[cat.id] = {
        productsCount: catProds.length,
        activeProductsCount: catProds.filter(p => p.is_active).length,
        packagesCount,
        totalStock,
        outOfStockPkgs,
        lowStockPkgs,
      };
    });

    return map;
  }, [categories, products, packages, stockCounts]);

  const uncategorizedProducts = useMemo(() => {
    const catNames = new Set(categories.map(c => c.name));
    const catIds = new Set(categories.map(c => c.id));
    return products.filter(p => {
      const hasName = Boolean(p.category && catNames.has(p.category));
      const hasId = Boolean(p.category_id && catIds.has(p.category_id));
      return !hasName && !hasId;
    });
  }, [categories, products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter(cat => {
      if (statusFilter === 'active' && !cat.is_active) return false;
      if (statusFilter === 'off' && cat.is_active) return false;
      if (!q) return true;
      return cat.name.toLowerCase().includes(q) || cat.slug.toLowerCase().includes(q);
    });
  }, [categories, search, statusFilter]);

  const summary = useMemo(() => {
    const activeCount = categories.filter(c => c.is_active).length;
    const totalMapped = products.length - uncategorizedProducts.length;
    const totalAvail = Object.values(metricsByCategory).reduce((s, m) => s + m.totalStock, 0);
    return { activeCount, hiddenCount: categories.length - activeCount, totalMapped, totalAvail };
  }, [categories, products.length, uncategorizedProducts.length, metricsByCategory]);

  const openAdd = () => {
    setEditCat(null);
    setCatName('');
    setCatSlug('');
    setCatSort((categories[categories.length - 1]?.sort_order ?? 0) + 1);
    setCatActive(true);
    setShowModal(true);
  };

  const openEdit = (cat: Category) => {
    setEditCat(cat);
    setCatName(cat.name);
    setCatSlug(cat.slug);
    setCatSort(cat.sort_order);
    setCatActive(cat.is_active);
    setShowModal(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = catName.trim();
    if (!trimmedName) {
      showError('Category name required');
      return;
    }
    const slug =
      catSlug.trim() ||
      trimmedName
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '');

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        slug,
        sort_order: Number(catSort) || 0,
        is_active: catActive,
      };
      if (editCat) {
        const { error } = await supabase.from('categories').update(payload).eq('id', editCat.id);
        if (error) throw error;

        if (editCat.name !== trimmedName) {
          const linkedIds = products
            .filter(p => p.category_id === editCat.id || p.category === editCat.name)
            .map(p => p.id);
          if (linkedIds.length > 0) {
            const { error: syncErr } = await supabase
              .from('products')
              .update({ category: trimmedName, category_id: editCat.id })
              .in('id', linkedIds);
            if (syncErr) throw syncErr;
          }
        }
        showSuccess('Category updated');
      } else {
        const { error } = await supabase.from('categories').insert([payload]);
        if (error) throw error;
        showSuccess('Category created');
      }
      setShowModal(false);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = async (cat: Category) => {
    const { error } = await supabase
      .from('categories')
      .update({ is_active: !cat.is_active })
      .eq('id', cat.id);
    if (error) showError(error.message);
    else {
      showSuccess(`Category ${!cat.is_active ? 'activated' : 'hidden'}`);
      onReload();
    }
  };

  const deleteCategory = async (cat: Category) => {
    const m = metricsByCategory[cat.id];
    const prodCount = m?.productsCount || 0;
    const msg =
      prodCount > 0
        ? `"${cat.name}" currently contains ${prodCount} product(s). Delete anyway?`
        : `Delete category "${cat.name}"?`;
    if (!confirm(msg)) return;
    const { error } = await supabase.from('categories').delete().eq('id', cat.id);
    if (error) showError(error.message);
    else {
      showSuccess('Category deleted');
      onReload();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Summary Strip */}
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Categories</span>
          <span className="admin-summary-tile__val">{categories.length}</span>
          <span className="admin-summary-tile__meta">{summary.activeCount} active, {summary.hiddenCount} off</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Mapped Products</span>
          <span className="admin-summary-tile__val">{summary.totalMapped}</span>
          <span className="admin-summary-tile__meta">Of {products.length} total products</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Categorized Stock</span>
          <span className="admin-summary-tile__val" style={{ color: 'var(--accent)' }}>
            {summary.totalAvail.toLocaleString()}
          </span>
          <span className="admin-summary-tile__meta">Available keys &amp; logins</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Uncategorized</span>
          <span
            className="admin-summary-tile__val"
            style={{ color: uncategorizedProducts.length > 0 ? '#f59e0b' : 'var(--accent)' }}
          >
            {uncategorizedProducts.length}
          </span>
          <span className="admin-summary-tile__meta">
            {uncategorizedProducts.length > 0 ? 'Products need category' : 'All products assigned'}
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="admin-catalog-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)', pointerEvents: 'none' }} />
            <input
              style={{ ...inp, paddingLeft: '2.25rem', paddingRight: search ? '2.25rem' : '0.875rem' }}
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search category name or slug..."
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
            {(['all', 'active', 'off'] as const).map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`cat-pill ${statusFilter === st ? 'active' : ''}`}
              >
                {st === 'all' ? 'All' : st === 'active' ? 'Active' : 'Hidden'}
              </button>
            ))}
            <button type="button" onClick={openAdd} className="btn-accent" style={{ padding: '0.55rem 1rem', fontSize: '0.78rem' }}>
              <Plus size={14} /> New Category
            </button>
          </div>
        </div>
      </div>

      {/* Category Cards */}
      <div className="admin-cat-grid">
        {filtered.map(cat => {
          const m = metricsByCategory[cat.id] || {
            productsCount: 0,
            activeProductsCount: 0,
            packagesCount: 0,
            totalStock: 0,
            outOfStockPkgs: 0,
            lowStockPkgs: 0,
          };
          return (
            <div key={cat.id} className="admin-cat-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Tag size={15} color="var(--accent)" />
                    <span style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>{cat.name}</span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-mute)', marginTop: 4 }}>
                    /{cat.slug} · Order #{cat.sort_order}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`badge ${cat.is_active ? 'badge-green' : 'badge-dim'}`}
                  style={{ cursor: 'pointer' }}
                >
                  {cat.is_active ? 'Active' : 'Off'}
                </button>
              </div>

              <div className="admin-stat-bar">
                <div className="admin-stat-bar__cell">
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', color: 'var(--text-mute)', textTransform: 'uppercase' }}>Products</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1rem', color: 'var(--text)' }}>
                    {m.productsCount}
                  </span>
                </div>
                <div className="admin-stat-bar__cell">
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', color: 'var(--text-mute)', textTransform: 'uppercase' }}>Plans</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1rem', color: m.outOfStockPkgs > 0 ? '#f59e0b' : 'var(--text)' }}>
                    {m.packagesCount}
                  </span>
                </div>
                <div className="admin-stat-bar__cell">
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', color: 'var(--text-mute)', textTransform: 'uppercase' }}>Stock</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1rem', color: m.totalStock > 0 ? 'var(--accent)' : '#ef4444' }}>
                    {m.totalStock}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: 'auto' }}>
                <button
                  type="button"
                  onClick={() => onOpenCategoryProducts(cat.name)}
                  className="btn-ghost"
                  style={{ flex: 1, padding: '0.48rem 0.65rem', fontSize: '0.74rem' }}
                >
                  <Layers size={13} /> Products
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCategoryStock(cat.name)}
                  className="btn-ghost"
                  style={{ flex: 1, padding: '0.48rem 0.65rem', fontSize: '0.74rem' }}
                >
                  <Database size={13} /> Stock
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  style={{ width: 34, height: 34, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)', flexShrink: 0 }}
                >
                  <Edit2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteCategory(cat)}
                  aria-label={`Delete ${cat.name}`}
                  style={{ width: 34, height: 34, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444', flexShrink: 0 }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div style={{ gridColumn: '1 / -1', padding: '2.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.84rem', background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 16 }}>
            No categories matched your filter.
          </div>
        )}
      </div>

      {showModal && (
        <Modal title={editCat ? `Edit Category: ${editCat.name}` : 'Create Category'} onClose={() => setShowModal(false)}>
          <form onSubmit={saveCategory} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Category Name">
              <input
                style={inp}
                type="text"
                value={catName}
                onChange={e => setCatName(e.target.value)}
                placeholder="e.g. NON ROOT"
                required
              />
            </Field>
            <Field label="URL Slug">
              <input
                style={inp}
                type="text"
                value={catSlug}
                onChange={e => setCatSlug(e.target.value)}
                placeholder="e.g. non-root"
              />
            </Field>
            <Field label="Sort Order">
              <input
                style={inp}
                type="number"
                value={catSort}
                onChange={e => setCatSort(Number(e.target.value))}
              />
            </Field>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={catActive}
                onChange={e => setCatActive(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
              />
              Visible on storefront
            </label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowModal(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Save size={13} /> {saving ? 'Saving...' : editCat ? 'Save Category' : 'Create Category'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
