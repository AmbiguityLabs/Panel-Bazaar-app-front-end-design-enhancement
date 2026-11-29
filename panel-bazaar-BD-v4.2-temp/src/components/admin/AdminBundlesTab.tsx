import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { Package, Product } from '../../types';
import { comparePackageDuration, formatDuration } from '../../lib/duration';
import { Field, Modal, inp, ta } from './AdminShared';
import { Edit2, Package as PkgIcon, Plus, Save, Search, Trash2 } from 'lucide-react';

interface AdminBundlesTabProps {
  bundles: any[];
  packages: Package[];
  products: Product[];
  stockCounts?: Record<string, number>;
  onReload: () => void;
}

export function AdminBundlesTab({
  bundles,
  packages,
  products,
  stockCounts = {},
  onReload,
}: AdminBundlesTabProps) {
  const { showSuccess, showError } = useToast();
  const [showModal, setShowModal] = useState(false);
  const [editBundle, setEditBundle] = useState<any | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [price, setPrice] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [selectedPkgIds, setSelectedPkgIds] = useState<string[]>([]);
  const [pkgPickerSearch, setPkgPickerSearch] = useState('');
  const [saving, setSaving] = useState(false);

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

  const openCreate = () => {
    setEditBundle(null);
    setName('');
    setDesc('');
    setPrice(0);
    setIsActive(true);
    setSelectedPkgIds([]);
    setPkgPickerSearch('');
    setShowModal(true);
  };

  const openEdit = (b: any) => {
    setEditBundle(b);
    setName(b.name || '');
    setDesc(b.description || '');
    setPrice(Number(b.price) || 0);
    setIsActive(Boolean(b.is_active));
    setSelectedPkgIds((b.bundle_components || []).map((c: any) => c.package_id));
    setPkgPickerSearch('');
    setShowModal(true);
  };

  const togglePkg = (pkgId: string) => {
    setSelectedPkgIds(prev => (prev.includes(pkgId) ? prev.filter(id => id !== pkgId) : [...prev, pkgId]));
  };

  const pickerPackages = useMemo(() => {
    const q = pkgPickerSearch.trim().toLowerCase();
    return [...packages]
      .sort(comparePackageDuration)
      .filter(pk => {
        if (!q) return true;
        const prod = productMap.get(pk.product_id);
        return (
          (prod?.name || '').toLowerCase().includes(q) ||
          (prod?.category || '').toLowerCase().includes(q) ||
          formatDuration(pk.days, 'short').toLowerCase().includes(q)
        );
      });
  }, [packages, pkgPickerSearch, productMap]);

  const selectedOriginalSum = useMemo(
    () => selectedPkgIds.reduce((s, id) => s + (Number(packageMap.get(id)?.price) || 0), 0),
    [selectedPkgIds, packageMap],
  );

  const saveBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { showError('Bundle name required'); return; }
    if (Number(price) < 0 || !Number.isFinite(Number(price))) { showError('Enter a valid price'); return; }
    if (selectedPkgIds.length === 0) { showError('Select at least one package'); return; }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: desc.trim(),
        price: Number(price),
        is_active: isActive,
      };
      let bundleId = editBundle?.id as string | undefined;

      if (bundleId) {
        const { error } = await supabase.from('custom_bundles').update(payload).eq('id', bundleId);
        if (error) throw error;
        const { error: delErr } = await supabase.from('bundle_components').delete().eq('bundle_id', bundleId);
        if (delErr) throw delErr;
      } else {
        const { data, error } = await supabase.from('custom_bundles').insert([payload]).select('id').single();
        if (error) throw error;
        bundleId = data.id;
      }

      const compRows = selectedPkgIds.map(package_id => ({ bundle_id: bundleId, package_id }));
      const { error: compErr } = await supabase.from('bundle_components').insert(compRows);
      if (compErr) throw compErr;

      showSuccess(editBundle ? 'Bundle updated!' : 'Bundle created!');
      setShowModal(false);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to save bundle');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (id: string, cur: boolean) => {
    const { error } = await supabase.from('custom_bundles').update({ is_active: !cur }).eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess(`Bundle ${!cur ? 'activated' : 'disabled'}`);
      onReload();
    }
  };

  const delBundle = async (id: string) => {
    if (!confirm('Delete this bundle?')) return;
    const { error } = await supabase.from('custom_bundles').delete().eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess('Bundle deleted');
      onReload();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text)' }}>
          Custom Bundles ({bundles.length})
        </span>
        <button type="button" onClick={openCreate} className="btn-accent" style={{ fontSize: '0.76rem', padding: '0.52rem 0.95rem' }}>
          <Plus size={13} /> Add Bundle
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {bundles.map(b => {
          const comps = b.bundle_components || [];
          const regularTotal = comps.reduce((s: number, c: any) => s + (Number(packageMap.get(c.package_id)?.price) || 0), 0);
          const savings = regularTotal > Number(b.price) ? regularTotal - Number(b.price) : 0;
          const outCount = comps.filter((c: any) => (stockCounts[c.package_id] ?? 0) === 0).length;

          return (
            <div key={b.id} style={{ padding: '1.15rem 1.2rem', background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 16, boxShadow: 'var(--shadow-card)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)' }}>{b.name}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.84rem', color: 'var(--accent)' }}>
                      ৳{Number(b.price).toLocaleString()}
                    </span>
                    {savings > 0 && (
                      <span className="badge badge-green">Save ৳{savings.toLocaleString()}</span>
                    )}
                    {outCount > 0 && (
                      <span className="badge badge-red">{outCount} component out</span>
                    )}
                  </div>
                  {b.description && <div style={{ fontSize: '0.73rem', color: 'var(--text-mute)', marginTop: 4 }}>{b.description}</div>}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.55rem' }}>
                    {comps.map((c: any) => {
                      const pkg = packageMap.get(c.package_id);
                      const prod = pkg ? productMap.get(pkg.product_id) : undefined;
                      const avail = stockCounts[c.package_id] ?? 0;
                      return (
                        <span key={c.id} className={`badge ${avail === 0 ? 'badge-red' : 'badge-blue'}`}>
                          <PkgIcon size={10} /> {prod?.name || c.packages?.products?.name || 'Package'} · {formatDuration(pkg?.days ?? c.packages?.days, 'short')} ({avail})
                        </span>
                      );
                    })}
                    {comps.length === 0 && <span className="badge badge-dim">No packages linked</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => toggleActive(b.id, b.is_active)}
                    className={`badge ${b.is_active ? 'badge-green' : 'badge-dim'}`}
                    style={{ cursor: 'pointer', padding: '0.28rem 0.55rem', fontSize: '0.65rem' }}
                  >
                    {b.is_active ? 'Active' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    aria-label={`Edit ${b.name}`}
                    style={{ width: 30, height: 30, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}
                  >
                    <Edit2 size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => delBundle(b.id)}
                    aria-label={`Delete ${b.name}`}
                    style={{ width: 30, height: 30, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {bundles.length === 0 && (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.82rem', background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 16 }}>
            No custom bundles yet.
          </div>
        )}
      </div>

      {showModal && (
        <Modal title={editBundle ? 'Edit Bundle' : 'Create Custom Bundle'} maxWidth={560} onClose={() => setShowModal(false)}>
          <form onSubmit={saveBundle} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Bundle Name"><input style={inp} type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Weekend Combo" required /></Field>
            <Field label="Description"><textarea style={{ ...ta, minHeight: 80 }} value={desc} onChange={e => setDesc(e.target.value)} placeholder="Short summary..." /></Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.65rem', alignItems: 'end' }}>
              <Field label="Bundle Price (৳)"><input style={inp} type="number" min={0} value={price} onChange={e => setPrice(Number(e.target.value))} required /></Field>
              {selectedOriginalSum > 0 && (
                <div style={{ padding: '0.68rem 0.85rem', borderRadius: 11, background: 'var(--input-bg)', border: '1px solid var(--line)', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-mute)' }}>
                  Value: ৳{selectedOriginalSum.toLocaleString()}
                </div>
              )}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
              <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--accent)' }} />
              Active (visible on Bundles page)
            </label>
            <Field label={`Included Packages (${selectedPkgIds.length} selected)`}>
              <div style={{ position: 'relative', marginBottom: '0.35rem' }}>
                <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)', pointerEvents: 'none' }} />
                <input
                  style={{ ...inp, padding: '0.48rem 0.75rem 0.48rem 2rem', fontSize: '0.76rem' }}
                  type="text"
                  value={pkgPickerSearch}
                  onChange={e => setPkgPickerSearch(e.target.value)}
                  placeholder="Filter packages by product or duration..."
                />
              </div>
              <div style={{ maxHeight: 210, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem', padding: '0.5rem', background: 'var(--input-bg)', border: '1px solid var(--line-2)', borderRadius: 11 }}>
                {pickerPackages.map(pk => {
                  const prod = productMap.get(pk.product_id);
                  const checked = selectedPkgIds.includes(pk.id);
                  const avail = stockCounts[pk.id] ?? 0;
                  return (
                    <label key={pk.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.38rem 0.5rem', borderRadius: 8, background: checked ? 'var(--accent-s)' : 'transparent', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                      <input type="checkbox" checked={checked} onChange={() => togglePkg(pk.id)} style={{ accentColor: 'var(--accent)' }} />
                      <span style={{ flex: 1 }}>{prod?.name || 'Product'} · {formatDuration(pk.days, 'short')}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: avail === 0 ? '#ef4444' : 'var(--text-mute)' }}>{avail} stock</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--accent)' }}>৳{Number(pk.price).toLocaleString()}</span>
                    </label>
                  );
                })}
              </div>
            </Field>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowModal(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={saving} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}><Save size={13} /> {saving ? 'Saving…' : editBundle ? 'Update' : 'Create'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
