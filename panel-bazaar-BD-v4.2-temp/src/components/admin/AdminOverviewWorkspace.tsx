import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { Category, Package, Product } from '../../types';
import { formatDuration } from '../../lib/duration';
import { AdminSection } from './adminTypes';
import {
  CheckCircle, CreditCard, Database, HelpCircle, Layers, Plus, ShoppingBag, Tag, XCircle,
} from 'lucide-react';

interface AdminOverviewWorkspaceProps {
  revenue: number;
  deliveredOrdersCount: number;
  totalOrdersCount: number;
  availableStock: number;
  soldStock: number;
  totalWalletBalance: number;
  usersCount: number;
  categories: Category[];
  pendingTopupsList: any[];
  pendingRequestsList: any[];
  orders: any[];
  products: Product[];
  packages: Package[];
  stockCounts: Record<string, number>;
  onNavigate: (section: AdminSection) => void;
  onOpenCategoryProducts: (categoryName: string) => void;
  onOpenCategoryStock: (categoryName: string) => void;
  onQuickRestock: (packageId: string) => void;
  onInspectCustomer: (userId: string) => void;
  onReload: () => void;
}

export function AdminOverviewWorkspace({
  revenue,
  deliveredOrdersCount,
  totalOrdersCount,
  availableStock,
  soldStock,
  totalWalletBalance,
  usersCount,
  categories,
  pendingTopupsList,
  pendingRequestsList,
  orders,
  products,
  packages,
  stockCounts,
  onNavigate,
  onOpenCategoryProducts,
  onOpenCategoryStock,
  onQuickRestock,
  onInspectCustomer,
  onReload,
}: AdminOverviewWorkspaceProps) {
  const { showSuccess, showError } = useToast();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const lowStockPackages = useMemo(() => {
    return packages
      .filter(pk => pk.is_active)
      .map(pk => {
        const prod = products.find(p => p.id === pk.product_id);
        const count = stockCounts[pk.id] ?? 0;
        return { pk, prod, count };
      })
      .filter(x => x.prod && x.prod.is_active && x.count <= 5)
      .sort((a, b) => a.count - b.count);
  }, [packages, products, stockCounts]);

  const categoryHealth = useMemo(() => {
    const pkgByProduct = new Map<string, Package[]>();
    packages.forEach(pk => {
      const list = pkgByProduct.get(pk.product_id) || [];
      list.push(pk);
      pkgByProduct.set(pk.product_id, list);
    });

    return categories.map(cat => {
      const catProds = products.filter(p => p.category_id === cat.id || p.category === cat.name);
      let avail = 0;
      let pkgCount = 0;
      let outCount = 0;
      catProds.forEach(prod => {
        const pkgs = pkgByProduct.get(prod.id) || [];
        pkgCount += pkgs.length;
        pkgs.forEach(pk => {
          const c = stockCounts[pk.id] ?? 0;
          avail += c;
          if (pk.is_active && prod.is_active && c === 0) outCount += 1;
        });
      });
      return {
        cat,
        productsCount: catProds.length,
        pkgCount,
        avail,
        outCount,
      };
    });
  }, [categories, products, packages, stockCounts]);

  const pendingTopups = pendingTopupsList.length;
  const pendingRequests = pendingRequestsList.length;
  const actionTotal = pendingTopups + pendingRequests;

  const approveTopupInline = async (t: any) => {
    setBusyKey(`topup-${t.id}`);
    try {
      const { data, error } = await supabase.rpc('admin_process_action', {
        p_action: 'approve_topup',
        p_data: {
          session_id: t.id,
          txn_id: t.txn_id || '',
          mfs_type: t.mfs_type || 'manual_admin',
        },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Approval failed');
      showSuccess(`Approved ৳${Number(t.amount).toLocaleString()} for ${t.users?.email || 'user'}`);
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to approve topup');
    } finally {
      setBusyKey(null);
    }
  };

  const rejectTopupInline = async (t: any) => {
    if (!confirm(`Reject ৳${t.amount} topup for ${t.users?.email || t.user_id}?`)) return;
    setBusyKey(`topup-${t.id}`);
    try {
      const { data, error } = await supabase.rpc('admin_process_action', {
        p_action: 'reject_topup',
        p_data: { session_id: t.id },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Reject failed');
      showSuccess('Topup rejected');
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to reject topup');
    } finally {
      setBusyKey(null);
    }
  };

  const updateReqInline = async (id: string, stat: 'done' | 'rejected') => {
    setBusyKey(`req-${id}`);
    try {
      const { error } = await supabase
        .from('stock_requests')
        .update({ stat, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
      showSuccess(stat === 'done' ? 'Request marked done' : 'Request rejected');
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to update request');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Executive KPIs */}
      <div className="admin-kpi-grid">
        <div className="admin-kpi" onClick={() => onNavigate('orders')}>
          <span className="admin-summary-tile__label">Revenue</span>
          <div className="admin-summary-tile__val" style={{ color: 'var(--accent)', fontSize: '1.42rem' }}>
            ৳{revenue.toLocaleString()}
          </div>
          <div className="admin-summary-tile__meta">
            {deliveredOrdersCount} delivered / {totalOrdersCount} total
          </div>
        </div>

        <div className="admin-kpi" onClick={() => onNavigate('stock')}>
          <span className="admin-summary-tile__label">Available Stock</span>
          <div className="admin-summary-tile__val" style={{ fontSize: '1.42rem' }}>
            {availableStock.toLocaleString()}
          </div>
          <div className="admin-summary-tile__meta">
            {soldStock.toLocaleString()} keys sold
          </div>
        </div>

        <div className="admin-kpi" onClick={() => onNavigate('users')}>
          <span className="admin-summary-tile__label">Customer Wallets</span>
          <div className="admin-summary-tile__val" style={{ color: '#38bdf8', fontSize: '1.42rem' }}>
            ৳{totalWalletBalance.toLocaleString()}
          </div>
          <div className="admin-summary-tile__meta">
            {usersCount} accounts
          </div>
        </div>

        <div
          className="admin-kpi"
          onClick={() => onNavigate(pendingTopups > 0 ? 'topups' : 'requests')}
        >
          <span className="admin-summary-tile__label">Pending Queue</span>
          <div className="admin-summary-tile__val" style={{ color: actionTotal > 0 ? '#f59e0b' : 'var(--accent)', fontSize: '1.42rem' }}>
            {actionTotal}
          </div>
          <div className="admin-summary-tile__meta">
            {pendingTopups} topups · {pendingRequests} requests
          </div>
        </div>
      </div>

      {/* Operational Split Workspace */}
      <div className="admin-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Pending Triage Card */}
          <div className="admin-surface-card">
            <div className="admin-surface-card__head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <CreditCard size={16} color="#f59e0b" />
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)' }}>
                  Pending Triage ({actionTotal})
                </span>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <button type="button" onClick={() => onNavigate('topups')} className="btn-ghost" style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem' }}>
                  Topups ({pendingTopups})
                </button>
                <button type="button" onClick={() => onNavigate('requests')} className="btn-ghost" style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem' }}>
                  Requests ({pendingRequests})
                </button>
              </div>
            </div>

            <div style={{ padding: '0.9rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {pendingTopupsList.slice(0, 4).map((t: any) => (
                <div key={`tp-${t.id}`} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', padding: '0.8rem 0.95rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)' }}>
                  <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-yellow">Topup</span>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>{t.users?.email || t.user_id?.slice(0, 8)}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent)', fontSize: '0.84rem' }}>৳{Number(t.amount).toLocaleString()}</span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-mute)', marginTop: 4 }}>
                      {t.merchant_order_id || t.id.slice(0, 8)} · {new Date(t.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', flexShrink: 0 }}>
                    <button type="button" disabled={busyKey === `topup-${t.id}`} onClick={() => approveTopupInline(t)} className="btn-accent" style={{ padding: '0.42rem 0.75rem', fontSize: '0.72rem' }}>
                      <CheckCircle size={13} /> Approve
                    </button>
                    <button type="button" disabled={busyKey === `topup-${t.id}`} onClick={() => rejectTopupInline(t)} aria-label="Reject topup" className="btn-ghost" style={{ padding: '0.42rem 0.65rem', fontSize: '0.72rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.28)' }}>
                      <XCircle size={13} />
                    </button>
                  </div>
                </div>
              ))}

              {pendingRequestsList.slice(0, 4).map((r: any) => (
                <div key={`rq-${r.id}`} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', padding: '0.8rem 0.95rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)' }}>
                  <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-blue"><HelpCircle size={10} /> Request</span>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>{r.product_name}</span>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-mute)', marginTop: 4 }}>
                      {r.users?.email} {r.note ? `· ${r.note}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', flexShrink: 0 }}>
                    <button type="button" disabled={busyKey === `req-${r.id}`} onClick={() => updateReqInline(r.id, 'done')} className="btn-accent" style={{ padding: '0.42rem 0.75rem', fontSize: '0.72rem' }}>
                      <CheckCircle size={13} /> Done
                    </button>
                    <button type="button" disabled={busyKey === `req-${r.id}`} onClick={() => updateReqInline(r.id, 'rejected')} aria-label="Reject request" className="btn-ghost" style={{ padding: '0.42rem 0.65rem', fontSize: '0.72rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.28)' }}>
                      <XCircle size={13} />
                    </button>
                  </div>
                </div>
              ))}

              {actionTotal === 0 && (
                <div style={{ padding: '1.35rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--accent)' }}>
                  All caught up — no pending topups or requests.
                </div>
              )}
            </div>
          </div>

          {/* Recent Orders */}
          <div className="admin-surface-card">
            <div className="admin-surface-card__head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <ShoppingBag size={16} color="var(--accent)" />
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)' }}>Recent Orders</span>
              </div>
              <button type="button" onClick={() => onNavigate('orders')} className="btn-ghost" style={{ padding: '0.35rem 0.75rem', fontSize: '0.72rem' }}>
                All Orders
              </button>
            </div>
            <div className="table-wrap" style={{ borderRadius: 0 }}>
              <table className="lumen-table">
                <thead>
                  <tr><th>ID</th><th>Customer</th><th>Product</th><th>Amount</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {orders.slice(0, 6).map((o: any) => (
                    <tr key={o.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}>#{o.id.slice(-5).toUpperCase()}</td>
                      <td style={{ fontSize: '0.76rem' }}>
                        {o.user_id ? (
                          <button
                            type="button"
                            onClick={() => onInspectCustomer(o.user_id)}
                            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text)', cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'var(--line-2)', font: 'inherit' }}
                          >
                            {o.users?.email?.split('@')[0] || o.user_id.slice(0, 8)}
                          </button>
                        ) : '—'}
                      </td>
                      <td style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        {o.source === 'bundle' ? (o.custom_bundles?.name || 'Bundle') : (o.packages?.products?.name || '—')}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)', fontWeight: 700 }}>৳{Number(o.amount_paid).toLocaleString()}</td>
                      <td>
                        <span className={`badge ${(o.status === 'completed' || o.status === 'delivered') ? 'badge-green' : o.status === 'pending' ? 'badge-yellow' : 'badge-red'}`}>
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 && (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-mute)' }}>No orders yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Low-Stock Restock Radar */}
        <div className="admin-surface-card">
          <div className="admin-surface-card__head">
            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)' }}>
              Low-Stock Radar ({lowStockPackages.length})
            </span>
            <button type="button" onClick={() => onNavigate('stock')} className="btn-ghost" style={{ padding: '0.35rem 0.75rem', fontSize: '0.72rem' }}>
              Stock Vault
            </button>
          </div>
          <div style={{ padding: '0.9rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: 520, overflowY: 'auto' }}>
            {lowStockPackages.slice(0, 14).map(({ pk, prod, count }) => (
              <div key={pk.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', padding: '0.75rem 0.9rem', borderRadius: 12, background: 'var(--input-bg)', border: '1px solid var(--line)' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {prod?.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-mute)' }}>
                      {prod?.category} · {formatDuration(pk.days, 'short')} · ৳{Number(pk.price).toLocaleString()}
                    </span>
                    <span className={`badge ${count === 0 ? 'badge-red' : 'badge-yellow'}`}>
                      {count === 0 ? 'Out (0)' : `${count} left`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickRestock(pk.id)}
                  className="btn-accent"
                  style={{ padding: '0.4rem 0.75rem', fontSize: '0.7rem', flexShrink: 0 }}
                >
                  <Plus size={12} /> Restock
                </button>
              </div>
            ))}
            {lowStockPackages.length === 0 && (
              <div style={{ padding: '1.75rem', textAlign: 'center', fontSize: '0.8rem', color: 'var(--accent)' }}>
                All active packages have healthy stock (&gt;5).
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown Table (clean, structured, non-cluttered) */}
      <div className="admin-surface-card">
        <div className="admin-surface-card__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Tag size={16} color="var(--accent)" />
            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)' }}>
              Inventory by Category ({categories.length})
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => onNavigate('categories')} className="btn-ghost" style={{ padding: '0.35rem 0.75rem', fontSize: '0.72rem' }}>
              Categories
            </button>
            <button type="button" onClick={() => onNavigate('packages')} className="btn-ghost" style={{ padding: '0.35rem 0.75rem', fontSize: '0.72rem' }}>
              Packages
            </button>
          </div>
        </div>

        <div className="table-wrap" style={{ borderRadius: 0 }}>
          <table className="lumen-table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>Category</th>
                <th>Products</th>
                <th>Plans</th>
                <th>Available Stock</th>
                <th>Health</th>
                <th style={{ textAlign: 'right' }}>Open</th>
              </tr>
            </thead>
            <tbody>
              {categoryHealth.map(({ cat, productsCount, pkgCount, avail, outCount }) => (
                <tr key={cat.id}>
                  <td style={{ fontWeight: 700, color: 'var(--text)' }}>{cat.name}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{productsCount}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{pkgCount}</td>
                  <td>
                    <span className={`badge ${avail > 0 ? 'badge-green' : 'badge-red'}`}>{avail} keys</span>
                  </td>
                  <td>
                    {outCount > 0 ? (
                      <span className="badge badge-yellow">{outCount} empty</span>
                    ) : (
                      <span className="badge badge-dim">Healthy</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        onClick={() => onOpenCategoryProducts(cat.name)}
                        className="btn-ghost"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.7rem' }}
                      >
                        <Layers size={12} /> Products
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCategoryStock(cat.name)}
                        className="btn-ghost"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.7rem' }}
                      >
                        <Database size={12} /> Stock
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {categoryHealth.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-mute)' }}>
                    No categories configured yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
