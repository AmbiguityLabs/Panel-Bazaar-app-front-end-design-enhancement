import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { AdminDataTable, AdminTableColumn, Field, Modal, PaginationBar, inp, sel } from './AdminShared';
import { CheckCircle, Clock, Coins, Eye, Search, Shield, UserCheck, Wallet, XCircle } from 'lucide-react';

interface AdminUsersFinanceProps {
  currentUserId: string;
  users: any[];
  orders: any[];
  topups: any[];
  transactions: any[];
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
  onReload: () => void;
}

export function AdminUsersTab({
  currentUserId,
  users,
  orders = [],
  topups = [],
  transactions = [],
  inspectUserId,
  onClearInspectUser,
  onReload,
}: Partial<Pick<AdminUsersFinanceProps, 'orders' | 'topups' | 'transactions' | 'inspectUserId' | 'onClearInspectUser'>> & {
  currentUserId: string;
  users: any[];
  onReload: () => void;
}) {
  const { showSuccess, showError } = useToast();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'admin'>('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const [inspectTarget, setInspectTarget] = useState<any | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<any | null>(null);
  const [adjMode, setAdjMode] = useState<'credit' | 'debit'>('credit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjType, setAdjType] = useState<'topup' | 'bonus' | 'refund' | 'purchase'>('topup');
  const [adjNote, setAdjNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!inspectUserId) return;
    const found = users.find(u => u.id === inspectUserId);
    if (found) setInspectTarget(found);
  }, [inspectUserId, users]);

  useEffect(() => {
    if (!inspectTarget) return;
    const fresh = users.find(u => u.id === inspectTarget.id);
    if (fresh) setInspectTarget(fresh);
  }, [users, inspectTarget]);

  useEffect(() => {
    setPage(0);
  }, [search, roleFilter]);

  const summary = useMemo(() => {
    let admins = 0;
    let referred = 0;
    let totalBalance = 0;
    users.forEach(u => {
      if (u.role === 'admin') admins += 1;
      if (u.referrer_id) referred += 1;
      totalBalance += Number(u.balance) || 0;
    });
    return { total: users.length, admins, referred, totalBalance };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.email?.toLowerCase().includes(q) ||
        u.display_name?.toLowerCase().includes(q) ||
        u.id?.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const paged = useMemo(
    () => filtered.slice(page * pageSize, (page + 1) * pageSize),
    [filtered, page, pageSize],
  );

  const openAdjust = (u: any) => {
    setAdjustTarget(u);
    setAdjMode('credit');
    setAdjAmount('');
    setAdjType('topup');
    setAdjNote('');
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const raw = Number(adjAmount);
    if (!Number.isFinite(raw) || raw <= 0) {
      showError('Enter a valid positive amount');
      return;
    }
    const signedAmount = adjMode === 'debit' ? -raw : raw;
    if (Number(adjustTarget.balance) + signedAmount < 0) {
      showError('User balance cannot become negative');
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('admin_process_action', {
        p_action: 'adjust_balance',
        p_data: {
          target_user_id: adjustTarget.id,
          amount: signedAmount,
          tx_type: adjType,
          note: adjNote.trim() || `Admin ${adjMode} adjustment`,
        },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Balance adjustment failed');
      showSuccess(`Balance updated to ৳${Number(data.new_balance).toLocaleString()}`);
      setAdjustTarget(null);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to adjust balance');
    } finally {
      setSaving(false);
    }
  };

  const toggleRole = async (u: any) => {
    if (u.id === currentUserId) {
      showError('You cannot demote your own admin account here');
      return;
    }
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    if (!confirm(`Change ${u.email} role to ${nextRole.toUpperCase()}?`)) return;
    const { error } = await supabase.from('users').update({ role: nextRole }).eq('id', u.id);
    if (error) showError(error.message);
    else {
      showSuccess(`Role changed to ${nextRole}`);
      onReload();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Accounts</span>
          <span className="admin-summary-tile__value">{summary.total}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Admins</span>
          <span className="admin-summary-tile__value" style={{ color: '#38bdf8' }}>{summary.admins}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Referred Users</span>
          <span className="admin-summary-tile__value">{summary.referred}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Wallet Liability</span>
          <span className="admin-summary-tile__value" style={{ color: 'var(--accent)' }}>৳{summary.totalBalance.toLocaleString()}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)' }} />
          <input
            style={{ ...inp, paddingLeft: '2.25rem' }}
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by email, name, or user ID..."
          />
        </div>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          {(['all', 'user', 'admin'] as const).map(r => (
            <button key={r} type="button" onClick={() => setRoleFilter(r)} className={`cat-pill ${roleFilter === r ? 'active' : ''}`}>
              {r === 'all' ? `All (${summary.total})` : r === 'admin' ? `Admins (${summary.admins})` : `Users (${summary.total - summary.admins})`}
            </button>
          ))}
        </div>
      </div>

      <div className="admin-surface-card">
        <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {paged.map(u => (
            <div key={u.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem', padding: '0.95rem 1.05rem', background: 'var(--input-bg)', border: '1px solid var(--line)', borderRadius: 12 }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text)' }}>{u.display_name || u.email?.split('@')[0] || 'User'}</span>
                  <span className={`badge ${u.role === 'admin' ? 'badge-blue' : 'badge-dim'}`}>{u.role}</span>
                  {u.referrer_id && <span className="badge badge-yellow">Referred</span>}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-mute)', marginTop: 2 }}>{u.email}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.62rem', color: 'var(--text-faint)', marginTop: 2 }}>
                  Joined {new Date(u.created_at).toLocaleDateString()} · ID: {u.id.slice(0, 8)}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right', marginRight: '0.2rem' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.92rem', color: 'var(--accent)' }}>
                    ৳{Number(u.balance || 0).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectTarget(u)}
                  className="btn-ghost"
                  style={{ padding: '0.4rem 0.65rem', fontSize: '0.68rem' }}
                  title="View customer activity"
                >
                  <Eye size={12} /> 360°
                </button>
                <button
                  type="button"
                  onClick={() => openAdjust(u)}
                  className="btn-accent"
                  style={{ padding: '0.4rem 0.7rem', fontSize: '0.68rem' }}
                >
                  <Wallet size={12} /> Balance
                </button>
                <button
                  type="button"
                  onClick={() => toggleRole(u)}
                  className="btn-ghost"
                  style={{ padding: '0.4rem 0.65rem', fontSize: '0.68rem' }}
                  title="Toggle role"
                >
                  {u.role === 'admin' ? <UserCheck size={12} /> : <Shield size={12} />}
                  {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                </button>
              </div>
            </div>
          ))}
          {paged.length === 0 && (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.8rem' }}>No users found.</div>
          )}
        </div>

        {filtered.length > 0 && (
          <PaginationBar
            page={page}
            pageSize={pageSize}
            totalItems={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={n => { setPageSize(n); setPage(0); }}
          />
        )}
      </div>

      {inspectTarget && (() => {
        const userOrders = orders.filter(o => o.user_id === inspectTarget.id);
        const userTopups = topups.filter(t => t.user_id === inspectTarget.id);
        const userTx = transactions.filter(tx => tx.user_id === inspectTarget.id);
        const closeInspect = () => {
          setInspectTarget(null);
          onClearInspectUser?.();
        };
        return (
          <Modal title={`Customer 360°: ${inspectTarget.display_name || inspectTarget.email}`} maxWidth={660} onClose={closeInspect}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.9rem', borderRadius: 14, background: 'var(--glass)', border: '1px solid var(--line)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text)' }}>{inspectTarget.email}</span>
                    <span className={`badge ${inspectTarget.role === 'admin' ? 'badge-blue' : 'badge-dim'}`}>{inspectTarget.role}</span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.64rem', color: 'var(--text-mute)', marginTop: 3 }}>
                    ID: {inspectTarget.id} · Joined {new Date(inspectTarget.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '1.25rem', color: 'var(--accent)' }}>
                    ৳{Number(inspectTarget.balance || 0).toLocaleString()}
                  </div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-mute)' }}>Current Wallet</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => openAdjust(inspectTarget)} className="btn-accent" style={{ fontSize: '0.74rem', padding: '0.48rem 0.85rem' }}>
                  <Wallet size={13} /> Credit / Deduct Balance
                </button>
                <button type="button" onClick={() => toggleRole(inspectTarget)} className="btn-ghost" style={{ fontSize: '0.74rem', padding: '0.48rem 0.85rem' }}>
                  <Shield size={13} /> {inspectTarget.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                <div style={{ padding: '0.65rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)', textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1.05rem', color: 'var(--text)' }}>{userOrders.length}</div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-mute)' }}>Orders</div>
                </div>
                <div style={{ padding: '0.65rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)', textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1.05rem', color: 'var(--text)' }}>{userTopups.length}</div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-mute)' }}>Topup Sessions</div>
                </div>
                <div style={{ padding: '0.65rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)', textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1.05rem', color: 'var(--text)' }}>{userTx.length}</div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-mute)' }}>Ledger Entries</div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', marginBottom: '0.45rem' }}>
                  Recent Orders ({userOrders.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: 165, overflowY: 'auto' }}>
                  {userOrders.slice(0, 8).map((o: any) => (
                    <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.7rem', borderRadius: 10, background: 'var(--input-bg)', border: '1px solid var(--line)', fontSize: '0.75rem' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>
                        #{o.id.slice(-5).toUpperCase()} · {o.source === 'bundle' ? (o.custom_bundles?.name || 'Bundle') : (o.packages?.products?.name || 'Product')}
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)', fontWeight: 700 }}>
                        ৳{Number(o.amount_paid).toLocaleString()} ({o.status})
                      </span>
                    </div>
                  ))}
                  {userOrders.length === 0 && <div style={{ fontSize: '0.74rem', color: 'var(--text-mute)' }}>No orders placed yet.</div>}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', marginBottom: '0.45rem' }}>
                  Recent Ledger ({userTx.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: 165, overflowY: 'auto' }}>
                  {userTx.slice(0, 8).map((tx: any) => (
                    <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.7rem', borderRadius: 10, background: 'var(--input-bg)', border: '1px solid var(--line)', fontSize: '0.74rem' }}>
                      <span style={{ color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <strong>{tx.type}</strong> · {tx.note || '—'}
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: tx.type === 'purchase' || Number(tx.amount) < 0 ? '#ef4444' : 'var(--accent)', flexShrink: 0 }}>
                        ৳{Number(tx.amount).toLocaleString()} → ৳{Number(tx.balance_after).toLocaleString()}
                      </span>
                    </div>
                  ))}
                  {userTx.length === 0 && <div style={{ fontSize: '0.74rem', color: 'var(--text-mute)' }}>No ledger entries yet.</div>}
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}

      {adjustTarget && (
        <Modal title={`Adjust Balance: ${adjustTarget.email}`} onClose={() => setAdjustTarget(null)}>
          <form onSubmit={handleAdjustSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass)', border: '1px solid var(--line)', borderRadius: 11, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-mute)' }}>Current Balance</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent)' }}>৳{Number(adjustTarget.balance || 0).toLocaleString()}</span>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => { setAdjMode('credit'); setAdjType('topup'); }}
                className={adjMode === 'credit' ? 'btn-accent' : 'btn-ghost'}
                style={{ flex: 1, fontSize: '0.74rem', padding: '0.55rem' }}
              >
                + Add Credit
              </button>
              <button
                type="button"
                onClick={() => { setAdjMode('debit'); setAdjType('refund'); }}
                className={adjMode === 'debit' ? 'btn-accent' : 'btn-ghost'}
                style={{ flex: 1, fontSize: '0.74rem', padding: '0.55rem', ...(adjMode === 'debit' ? { background: '#ef4444' } : {}) }}
              >
                - Deduct Balance
              </button>
            </div>

            <Field label="Amount (৳)">
              <input style={inp} type="number" step="0.01" min="0.01" value={adjAmount} onChange={e => setAdjAmount(e.target.value)} placeholder="e.g. 500" required />
            </Field>

            <Field label="Ledger Type">
              <select style={sel} value={adjType} onChange={e => setAdjType(e.target.value as any)}>
                <option value="topup">topup</option>
                <option value="bonus">bonus</option>
                <option value="refund">refund</option>
                <option value="purchase">purchase</option>
              </select>
            </Field>

            <Field label="Note (visible in user transaction history)">
              <input style={inp} type="text" value={adjNote} onChange={e => setAdjNote(e.target.value)} placeholder="e.g. Manual bKash topup verified" />
            </Field>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setAdjustTarget(null)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={saving} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <Coins size={13} /> {saving ? 'Applying…' : 'Confirm'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function AdminTopupsTab({
  topups,
  onInspectCustomer,
  onReload,
}: Pick<AdminUsersFinanceProps, 'topups' | 'onReload'> & { onInspectCustomer?: (userId: string) => void }) {
  const { showSuccess, showError } = useToast();
  const [approveTarget, setApproveTarget] = useState<any | null>(null);
  const [txnInput, setTxnInput] = useState('');
  const [mfsInput, setMfsInput] = useState('manual_admin');
  const [busyId, setBusyId] = useState<string | null>(null);

  const summary = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    let pending = 0;
    let pendingAmount = 0;
    let completed = 0;
    let completedAmount = 0;
    let staleCount = 0;

    topups.forEach(t => {
      const amt = Number(t.amount) || 0;
      if (t.status === 'pending') {
        pending += 1;
        pendingAmount += amt;
        if (new Date(t.created_at).getTime() < cutoff) staleCount += 1;
      } else if (t.status === 'completed') {
        completed += 1;
        completedAmount += amt;
      }
    });

    return { total: topups.length, pending, pendingAmount, completed, completedAmount, staleCount };
  }, [topups]);

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setBusyId(approveTarget.id);
    try {
      const { data, error } = await supabase.rpc('admin_process_action', {
        p_action: 'approve_topup',
        p_data: {
          session_id: approveTarget.id,
          txn_id: txnInput.trim(),
          mfs_type: mfsInput.trim() || 'manual_admin',
        },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Approval failed');
      showSuccess(`Approved ৳${Number(approveTarget.amount).toLocaleString()} (${data.txn_id})`);
      setApproveTarget(null);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to approve topup');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (t: any) => {
    if (!confirm(`Reject pending topup of ৳${t.amount} for ${t.users?.email || t.user_id}?`)) return;
    setBusyId(t.id);
    try {
      const { data, error } = await supabase.rpc('admin_process_action', {
        p_action: 'reject_topup',
        p_data: { session_id: t.id },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Reject failed');
      showSuccess('Topup marked failed');
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to reject topup');
    } finally {
      setBusyId(null);
    }
  };

  const handleExpireStale = async () => {
    if (!confirm(`Mark ${summary.staleCount} pending topup sessions older than 24h as expired?`)) return;
    setBusyId('expire-stale');
    try {
      const { data, error } = await supabase.rpc('admin_process_action', {
        p_action: 'expire_stale_topups',
        p_data: {},
      });
      if (error) throw error;
      showSuccess(`Expired ${data?.expired_count ?? 0} stale topup sessions`);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to expire stale sessions');
    } finally {
      setBusyId(null);
    }
  };

  const badgeCls = (st: string) =>
    st === 'completed' ? 'badge-green' : st === 'pending' ? 'badge-yellow' : st === 'failed' ? 'badge-red' : 'badge-dim';

  const topupColumns = useMemo<AdminTableColumn<any>[]>(() => [
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: t => t.status || '',
      render: t => (
        <td>
          <span className={`badge ${badgeCls(t.status)}`}>{t.status}</span>
        </td>
      ),
    },
    {
      key: 'user',
      label: 'Customer',
      sortable: true,
      sortValue: t => t.users?.email || t.user_id || '',
      render: t => (
        <td style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text)' }}>
          {t.user_id && onInspectCustomer ? (
            <button
              type="button"
              onClick={() => onInspectCustomer(t.user_id)}
              style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text)', cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'var(--line-2)', font: 'inherit' }}
            >
              {t.users?.email || t.user_id.slice(0, 8)}
            </button>
          ) : (
            t.users?.email || t.user_id?.slice(0, 8)
          )}
        </td>
      ),
    },
    {
      key: 'ref',
      label: 'Order / TXN',
      sortable: true,
      sortValue: t => t.merchant_order_id || t.txn_id || t.id || '',
      render: t => (
        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.67rem', color: 'var(--text-mute)' }}>
          <div>{t.merchant_order_id || t.id.slice(0, 8)}</div>
          {(t.txn_id || t.mfs_type) && (
            <div style={{ fontSize: '0.62rem', color: 'var(--text-faint)' }}>
              {t.txn_id ? `TXN: ${t.txn_id}` : ''}{t.txn_id && t.mfs_type ? ' · ' : ''}{t.mfs_type || ''}
            </div>
          )}
        </td>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: t => Number(t.amount || 0),
      render: t => (
        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
          ৳{Number(t.amount).toLocaleString()}
        </td>
      ),
    },
    {
      key: 'created_at',
      label: 'Date',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: t => new Date(t.created_at).getTime(),
      render: t => (
        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-mute)', whiteSpace: 'nowrap' }}>
          {new Date(t.created_at).toLocaleString()}
        </td>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: t => (
        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
          {t.status === 'pending' ? (
            <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
              <button
                type="button"
                disabled={busyId === t.id}
                onClick={() => { setApproveTarget(t); setTxnInput(t.txn_id || ''); setMfsInput(t.mfs_type || 'manual_admin'); }}
                className="btn-accent"
                style={{ padding: '0.34rem 0.6rem', fontSize: '0.67rem' }}
              >
                <CheckCircle size={12} /> Approve
              </button>
              <button
                type="button"
                disabled={busyId === t.id}
                onClick={() => handleReject(t)}
                className="btn-ghost"
                style={{ padding: '0.34rem 0.55rem', fontSize: '0.67rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.28)' }}
              >
                <XCircle size={12} /> Reject
              </button>
            </div>
          ) : (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.64rem', color: 'var(--text-faint)' }}>—</span>
          )}
        </td>
      ),
    },
  ], [busyId, onInspectCustomer]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Sessions</span>
          <span className="admin-summary-tile__value">{summary.total}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Pending Review</span>
          <span className="admin-summary-tile__value" style={{ color: summary.pending > 0 ? '#f59e0b' : 'var(--accent)' }}>
            {summary.pending} (৳{summary.pendingAmount.toLocaleString()})
          </span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Credited Total</span>
          <span className="admin-summary-tile__value" style={{ color: 'var(--accent)' }}>
            ৳{summary.completedAmount.toLocaleString()}
          </span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Stale (24h+)</span>
          <span className="admin-summary-tile__value" style={{ color: summary.staleCount > 0 ? '#ef4444' : 'var(--text-mute)' }}>
            {summary.staleCount}
          </span>
        </div>
      </div>

      <AdminDataTable
        title="Topup Sessions"
        headerExtra={
          summary.staleCount > 0 ? (
            <button
              type="button"
              disabled={busyId === 'expire-stale'}
              onClick={handleExpireStale}
              className="btn-ghost"
              style={{ padding: '0.3rem 0.65rem', fontSize: '0.68rem', color: '#f59e0b', borderColor: 'rgba(245,158,11,0.3)' }}
            >
              <Clock size={12} /> Expire {summary.staleCount} Stale (24h+)
            </button>
          ) : undefined
        }
        data={topups}
        getRowKey={t => t.id}
        columns={topupColumns}
        initialSortKey="created_at"
        initialSortDir="desc"
        initialPageSize={25}
        minWidth={720}
        emptyText="No topup sessions matched."
        searchPlaceholder="Search email, merchant order ID, or TXN ID..."
        filterOptions={[
          { key: 'all', label: 'all' },
          { key: 'pending', label: 'pending' },
          { key: 'completed', label: 'completed' },
          { key: 'failed', label: 'failed' },
          { key: 'expired', label: 'expired' },
        ]}
        getFilterValue={t => t.status || ''}
        matchesSearch={(t, q, idQ) =>
          Boolean(t.users?.email?.toLowerCase().includes(q)) ||
          Boolean(t.merchant_order_id?.toLowerCase().includes(q)) ||
          Boolean(t.txn_id?.toLowerCase().includes(q)) ||
          Boolean(idQ && t.id?.toLowerCase().includes(idQ))
        }
      />

      {approveTarget && (
        <Modal title="Approve Pending Topup" onClose={() => setApproveTarget(null)}>
          <form onSubmit={handleApprove} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass)', border: '1px solid var(--line)', borderRadius: 11, fontSize: '0.78rem', color: 'var(--text-dim)' }}>
              <div>User: <strong>{approveTarget.users?.email}</strong></div>
              <div style={{ marginTop: 4 }}>Amount to credit: <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>৳{Number(approveTarget.amount).toLocaleString()}</strong></div>
            </div>
            <Field label="TXN ID (optional, auto-generated if empty)">
              <input style={inp} type="text" value={txnInput} onChange={e => setTxnInput(e.target.value)} placeholder="e.g. BKS8X92K1" />
            </Field>
            <Field label="MFS / Method">
              <input style={inp} type="text" value={mfsInput} onChange={e => setMfsInput(e.target.value)} placeholder="bkash / nagad / manual_admin" />
            </Field>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setApproveTarget(null)} className="btn-ghost" style={{ flex: 1, fontSize: '0.78rem' }}>Cancel</button>
              <button type="submit" disabled={busyId === approveTarget.id} className="btn-accent" style={{ flex: 1, fontSize: '0.78rem' }}>
                <CheckCircle size={13} /> {busyId === approveTarget.id ? 'Approving…' : 'Credit Wallet'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function AdminTransactionsTab({
  transactions,
  onInspectCustomer,
}: Pick<AdminUsersFinanceProps, 'transactions'> & { onInspectCustomer?: (userId: string) => void }) {
  const summary = useMemo(() => {
    let credits = 0;
    let purchases = 0;
    let bonuses = 0;
    transactions.forEach(tx => {
      const amt = Math.abs(Number(tx.amount) || 0);
      if (tx.type === 'topup') credits += amt;
      else if (tx.type === 'purchase') purchases += amt;
      else if (tx.type === 'bonus' || tx.type === 'refund') bonuses += amt;
    });
    return { total: transactions.length, credits, purchases, bonuses };
  }, [transactions]);

  const badgeCls = (t: string) =>
    t === 'topup' ? 'badge-blue' : t === 'bonus' ? 'badge-green' : t === 'purchase' ? 'badge-yellow' : 'badge-dim';

  const txColumns = useMemo<AdminTableColumn<any>[]>(() => [
    {
      key: 'type',
      label: 'Type',
      sortable: true,
      sortValue: tx => tx.type || '',
      render: tx => (
        <td>
          <span className={`badge ${badgeCls(tx.type)}`}>{tx.type}</span>
        </td>
      ),
    },
    {
      key: 'user',
      label: 'User',
      sortable: true,
      sortValue: tx => tx.users?.email || tx.user_id || '',
      render: tx => (
        <td style={{ fontSize: '0.73rem' }}>
          {tx.user_id && onInspectCustomer ? (
            <button
              type="button"
              onClick={() => onInspectCustomer(tx.user_id)}
              style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text)', cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'var(--line-2)', font: 'inherit' }}
            >
              {tx.users?.email || tx.user_id.slice(0, 8)}
            </button>
          ) : (
            tx.users?.email || tx.user_id?.slice(0, 8)
          )}
        </td>
      ),
    },
    {
      key: 'note',
      label: 'Note',
      sortable: true,
      sortValue: tx => tx.note || '',
      render: tx => (
        <td style={{ fontSize: '0.74rem', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {tx.note || '—'}
        </td>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: tx => Number(tx.amount || 0),
      render: tx => {
        const amt = Number(tx.amount);
        const isNeg = amt < 0 || tx.type === 'purchase';
        return (
          <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: isNeg ? '#ef4444' : 'var(--accent)' }}>
            {amt > 0 && tx.type !== 'purchase' ? `+৳${amt.toLocaleString()}` : `৳${amt.toLocaleString()}`}
          </td>
        );
      },
    },
    {
      key: 'balance_after',
      label: 'Bal After',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: tx => Number(tx.balance_after || 0),
      render: tx => (
        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.73rem' }}>
          ৳{Number(tx.balance_after).toLocaleString()}
        </td>
      ),
    },
    {
      key: 'created_at',
      label: 'Time',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: tx => new Date(tx.created_at).getTime(),
      render: tx => (
        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-mute)', whiteSpace: 'nowrap' }}>
          {new Date(tx.created_at).toLocaleString()}
        </td>
      ),
    },
  ], [onInspectCustomer]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Ledger Entries</span>
          <span className="admin-summary-tile__value">{summary.total}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Topup Credits</span>
          <span className="admin-summary-tile__value" style={{ color: '#38bdf8' }}>৳{summary.credits.toLocaleString()}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Purchases</span>
          <span className="admin-summary-tile__value" style={{ color: '#f59e0b' }}>৳{summary.purchases.toLocaleString()}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Bonus &amp; Refunds</span>
          <span className="admin-summary-tile__value" style={{ color: 'var(--accent)' }}>৳{summary.bonuses.toLocaleString()}</span>
        </div>
      </div>

      <AdminDataTable
        title="Transactions Ledger"
        data={transactions}
        getRowKey={tx => tx.id}
        columns={txColumns}
        initialSortKey="created_at"
        initialSortDir="desc"
        initialPageSize={25}
        minWidth={680}
        emptyText="No transactions found."
        searchPlaceholder="Search user email, note, or reference ID..."
        filterOptions={[
          { key: 'all', label: 'all' },
          { key: 'topup', label: 'topup' },
          { key: 'purchase', label: 'purchase' },
          { key: 'bonus', label: 'bonus' },
          { key: 'refund', label: 'refund' },
        ]}
        getFilterValue={tx => tx.type || ''}
        matchesSearch={(tx, q, idQ) =>
          Boolean(tx.users?.email?.toLowerCase().includes(q)) ||
          Boolean(tx.note?.toLowerCase().includes(q)) ||
          Boolean(idQ && tx.id?.toLowerCase().includes(idQ)) ||
          Boolean(tx.ref_id?.toLowerCase().includes(q))
        }
      />
    </div>
  );
}
