import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { Announcement } from '../../types';
import { Field, Modal, inp, sel, ta } from './AdminShared';
import { ThumbnailUploader } from './ThumbnailUploader';
import { Edit2, Megaphone, Plus, Save, Sparkles, Trash2 } from 'lucide-react';

interface AdminSettingsWorkspaceProps {
  initialBrandName: string;
  initialBrandLogo: string;
  initialBrandColor: string;
  announcements: Announcement[];
  onRefreshSiteSettings: () => Promise<void>;
  onReload: () => void;
}

const ACCENT_PRESETS = [
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Indigo', hex: '#6366f1' },
  { label: 'Sky', hex: '#0ea5e9' },
  { label: 'Amber', hex: '#f59e0b' },
  { label: 'Rose', hex: '#f43f5e' },
];

export function AdminSettingsWorkspace({
  initialBrandName,
  initialBrandLogo,
  initialBrandColor,
  announcements,
  onRefreshSiteSettings,
  onReload,
}: AdminSettingsWorkspaceProps) {
  const { showSuccess, showError } = useToast();

  const [brandName, setBrandName] = useState(initialBrandName);
  const [brandLogo, setBrandLogo] = useState(initialBrandLogo);
  const [brandColor, setBrandColor] = useState(initialBrandColor || '#10b981');
  const [savingBrand, setSavingBrand] = useState(false);

  const [annFilter, setAnnFilter] = useState<'all' | 'live' | 'off'>('all');
  const [showAnn, setShowAnn] = useState(false);
  const [editAnn, setEditAnn] = useState<Announcement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annType, setAnnType] = useState<'info' | 'warning' | 'emergency'>('info');
  const [annActive, setAnnActive] = useState(true);
  const [savingAnn, setSavingAnn] = useState(false);

  useEffect(() => {
    setBrandName(initialBrandName);
    setBrandLogo(initialBrandLogo);
    setBrandColor(initialBrandColor || '#10b981');
  }, [initialBrandName, initialBrandLogo, initialBrandColor]);

  const liveAnnCount = useMemo(() => announcements.filter(a => a.is_active).length, [announcements]);

  const filteredAnnouncements = useMemo(() => {
    if (annFilter === 'live') return announcements.filter(a => a.is_active);
    if (annFilter === 'off') return announcements.filter(a => !a.is_active);
    return announcements;
  }, [announcements, annFilter]);

  const saveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) { showError('Site name required'); return; }
    setSavingBrand(true);
    try {
      const { error } = await supabase.from('site_settings').upsert([
        { key: 'site_name', value: brandName.trim() },
        { key: 'site_logo_url', value: brandLogo.trim() },
        { key: 'primary_color', value: brandColor.trim() },
      ], { onConflict: 'key' });
      if (error) throw error;

      const r = document.documentElement;
      r.style.setProperty('--accent', brandColor);
      const hex = brandColor.replace('#', '');
      if (hex.length === 6) {
        const rv = parseInt(hex.slice(0, 2), 16);
        const gv = parseInt(hex.slice(2, 4), 16);
        const bv = parseInt(hex.slice(4, 6), 16);
        r.style.setProperty('--accent-s', `rgba(${rv},${gv},${bv},0.12)`);
        r.style.setProperty('--accent-g', `rgba(${rv},${gv},${bv},0.45)`);
      }
      showSuccess('Store branding saved');
      await onRefreshSiteSettings();
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to save branding');
    } finally {
      setSavingBrand(false);
    }
  };

  const openNewAnn = () => {
    setEditAnn(null);
    setAnnTitle('');
    setAnnMessage('');
    setAnnType('info');
    setAnnActive(true);
    setShowAnn(true);
  };

  const openEditAnn = (a: Announcement) => {
    setEditAnn(a);
    setAnnTitle(a.title);
    setAnnMessage(a.message);
    setAnnType(a.type);
    setAnnActive(a.is_active);
    setShowAnn(true);
  };

  const saveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim()) { showError('Announcement title required'); return; }
    if (!annMessage.trim()) { showError('Announcement message required'); return; }
    setSavingAnn(true);
    try {
      const pl = { title: annTitle.trim(), message: annMessage.trim(), type: annType, is_active: annActive };
      if (editAnn) {
        const { error } = await supabase.from('announcements').update(pl).eq('id', editAnn.id);
        if (error) throw error;
        showSuccess('Announcement updated');
      } else {
        const { error } = await supabase.from('announcements').insert([pl]);
        if (error) throw error;
        showSuccess('Announcement added');
      }
      setShowAnn(false);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to save announcement');
    } finally {
      setSavingAnn(false);
    }
  };

  const toggleAnn = async (id: string, cur: boolean) => {
    const { error } = await supabase.from('announcements').update({ is_active: !cur }).eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess(`Announcement ${!cur ? 'activated' : 'paused'}`);
      onReload();
    }
  };

  const delAnn = async (id: string) => {
    if (!confirm('Delete this announcement?')) return;
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) showError(error.message);
    else {
      showSuccess('Deleted');
      onReload();
    }
  };

  return (
    <div className="admin-settings-grid">
      {/* Branding Panel */}
      <div className="admin-surface-card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <Sparkles size={16} color="var(--accent)" />
          <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text)' }}>Store Branding &amp; Logo</span>
        </div>

        <form onSubmit={saveBrand} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Field label="Site Name">
            <input style={inp} type="text" value={brandName} onChange={e => setBrandName(e.target.value)} placeholder="Panel Bazaar BD" />
          </Field>

          <Field label="Site Logo (Local Upload or URL)">
            <ThumbnailUploader value={brandLogo} onChange={setBrandLogo} folder="branding" aspect="1/1" />
          </Field>

          <Field label="Primary Accent Color">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input style={{ ...inp, flex: 1, fontFamily: 'var(--font-mono)' }} type="text" value={brandColor} onChange={e => setBrandColor(e.target.value)} placeholder="#10b981" />
                <input type="color" aria-label="Pick brand accent color" value={brandColor} onChange={e => setBrandColor(e.target.value)} style={{ width: 44, height: 44, borderRadius: 10, border: '1px solid var(--line-2)', cursor: 'pointer', padding: 2, background: 'var(--input-bg)' }} />
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {ACCENT_PRESETS.map(p => {
                  const selected = brandColor.toLowerCase() === p.hex.toLowerCase();
                  return (
                    <button
                      key={p.hex}
                      type="button"
                      onClick={() => setBrandColor(p.hex)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.26rem 0.55rem',
                        borderRadius: 99,
                        border: `1px solid ${selected ? p.hex : 'var(--line-2)'}`,
                        background: selected ? 'var(--accent-s)' : 'var(--input-bg)',
                        color: 'var(--text-dim)',
                        fontSize: '0.68rem',
                        fontFamily: 'var(--font-mono)',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ width: 10, height: 10, borderRadius: 99, background: p.hex, display: 'inline-block' }} />
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </Field>

          <button type="submit" disabled={savingBrand} className="btn-accent" style={{ width: '100%' }}>
            <Save size={14} /> {savingBrand ? 'Saving…' : 'Save Branding'}
          </button>
        </form>
      </div>

      {/* Announcements Panel */}
      <div className="admin-surface-card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Megaphone size={16} color="var(--accent)" />
            <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text)' }}>Announcements</span>
            <span className="badge badge-green">{liveAnnCount} live</span>
          </div>
          <button type="button" onClick={openNewAnn} className="btn-accent" style={{ fontSize: '0.72rem', padding: '0.45rem 0.85rem' }}>
            <Plus size={13} /> Broadcast
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
          {(['all', 'live', 'off'] as const).map(st => (
            <button key={st} type="button" onClick={() => setAnnFilter(st)} className={`cat-pill ${annFilter === st ? 'active' : ''}`}>
              {st === 'all' ? `All (${announcements.length})` : st === 'live' ? `Live (${liveAnnCount})` : `Off (${announcements.length - liveAnnCount})`}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {filteredAnnouncements.map(a => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', padding: '0.85rem', background: 'var(--input-bg)', border: '1px solid var(--line)', borderRadius: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span className={`badge ${a.type === 'emergency' ? 'badge-red' : a.type === 'warning' ? 'badge-yellow' : 'badge-blue'}`}>{a.type}</span>
                  <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text)' }}>{a.title}</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-mute)', marginTop: 4, lineHeight: 1.45 }}>{a.message}</div>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                <button type="button" onClick={() => toggleAnn(a.id, a.is_active)} className={`badge ${a.is_active ? 'badge-green' : 'badge-dim'}`} style={{ cursor: 'pointer', border: 'none', padding: '0.28rem 0.55rem', fontSize: '0.65rem' }}>
                  {a.is_active ? 'Live' : 'Off'}
                </button>
                <button type="button" onClick={() => openEditAnn(a)} aria-label="Edit announcement" style={{ width: 30, height: 30, background: 'var(--bg-1)', border: '1px solid var(--line-2)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}>
                  <Edit2 size={12} />
                </button>
                <button type="button" onClick={() => delAnn(a.id)} aria-label="Delete announcement" style={{ width: 30, height: 30, background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.18)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ef4444' }}>
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
          {filteredAnnouncements.length === 0 && (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.8rem' }}>No announcements matched.</div>
          )}
        </div>
      </div>

      {showAnn && (
        <Modal title={editAnn ? 'Edit Announcement' : 'New Announcement'} onClose={() => setShowAnn(false)}>
          <form onSubmit={saveAnn} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <Field label="Title">
              <input style={inp} type="text" value={annTitle} onChange={e => setAnnTitle(e.target.value)} placeholder="e.g. Server Maintenance Notice" required />
            </Field>
            <Field label="Severity">
              <select style={sel} value={annType} onChange={e => setAnnType(e.target.value as any)}>
                <option value="info">info</option>
                <option value="warning">warning</option>
                <option value="emergency">emergency</option>
              </select>
            </Field>
            <Field label="Message">
              <textarea style={ta} value={annMessage} onChange={e => setAnnMessage(e.target.value)} placeholder="Store-wide banner message..." required />
            </Field>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input type="checkbox" checked={annActive} onChange={e => setAnnActive(e.target.checked)} id="anna" style={{ width: 16, height: 16, accentColor: 'var(--accent)' }} />
              <label htmlFor="anna" style={{ fontSize: '0.82rem', color: 'var(--text-dim)', cursor: 'pointer' }}>Active (visible to users)</label>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowAnn(false)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={savingAnn} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Save size={13} /> {savingAnn ? 'Saving…' : editAnn ? 'Update' : 'Publish'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
