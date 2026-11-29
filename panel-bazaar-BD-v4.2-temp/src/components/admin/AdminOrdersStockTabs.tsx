import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { formatDuration } from '../../lib/duration';
import { AdminDataTable, AdminTableColumn, Modal, PaginationBar, inp } from './AdminShared';
import { Check, CheckCircle, Copy, Eye, Search, XCircle } from 'lucide-react';

export function AdminOrdersTab({
  orders,
  onInspectCustomer,
}: {
  orders: any[];
  onInspectCustomer?: (userId: string) => void;
}) {
  const { showSuccess } = useToast();
  const [detailOrder, setDetailOrder] = useState<any | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const summary = useMemo(() => {
    let delivered = 0;
    let pending = 0;
    let failed = 0;
    let revenue = 0;
    orders.forEach(o => {
      if (o.status === 'completed' || o.status === 'delivered') {
        delivered += 1;
        revenue += Number(o.amount_paid) || 0;
      } else if (o.status === 'pending') {
        pending += 1;
      } else {
        failed += 1;
      }
    });
    return { total: orders.length, delivered, pending, failed, revenue };
  }, [orders]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showSuccess('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const getItemLabel = (o: any) =>
    o.source === 'bundle'
      ? `${o.custom_bundles?.name || 'Custom Bundle'} (Bundle)`
      : `${o.packages?.products?.name || 'Product'}${o.packages?.days ? ` · ${formatDuration(o.packages.days, 'short')}` : ''}`;

  const columns = useMemo<AdminTableColumn<any>[]>(() => [
    {
      key: 'id',
      label: 'Order',
      sortable: true,
      sortValue: o => o.id || '',
      render: o => (
        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', whiteSpace: 'nowrap' }}>
          #{o.id.slice(-6).toUpperCase()}
        </td>
      ),
    },
    {
      key: 'user',
      label: 'Customer',
      sortable: true,
      sortValue: o => o.users?.email || o.user_id || '',
      render: o => (
        <td style={{ fontSize: '0.74rem' }}>
          {o.user_id && onInspectCustomer ? (
            <button
              type="button"
              onClick={() => onInspectCustomer(o.user_id)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: 'var(--text)',
                cursor: 'pointer',
                textDecoration: 'underline',
                textDecorationColor: 'var(--line-2)',
                font: 'inherit',
              }}
            >
              {o.users?.email || o.user_id.slice(0, 8)}
            </button>
          ) : (
            o.users?.email || o.user_id?.slice(0, 8)
          )}
        </td>
      ),
    },
    {
      key: 'item',
      label: 'Product / Bundle',
      sortable: true,
      sortValue: o => getItemLabel(o),
      render: o => (
        <td style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text)' }}>
          {getItemLabel(o)}
        </td>
      ),
    },
    {
      key: 'amount_paid',
      label: 'Price',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: o => Number(o.amount_paid || 0),
      render: o => (
        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
          ৳{Number(o.amount_paid).toLocaleString()}
        </td>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: o => o.status || '',
      render: o => (
        <td>
          <span
            className={`badge ${
              o.status === 'completed' || o.status === 'delivered'
                ? 'badge-green'
                : o.status === 'pending'
                  ? 'badge-yellow'
                  : 'badge-red'
            }`}
          >
            {o.status}
          </span>
        </td>
      ),
    },
    {
      key: 'created_at',
      label: 'Date',
      sortable: true,
      defaultSortDir: 'desc',
      sortValue: o => new Date(o.created_at).getTime(),
      render: o => (
        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.67rem', color: 'var(--text-mute)', whiteSpace: 'nowrap' }}>
          {new Date(o.created_at).toLocaleString()}
        </td>
      ),
    },
    {
      key: 'keys',
      label: 'Keys',
      align: 'right',
      render: o => (
        <td style={{ textAlign: 'right' }}>
          <button
            type="button"
            onClick={() => setDetailOrder(o)}
            className="btn-ghost"
            style={{ padding: '0.32rem 0.55rem', fontSize: '0.68rem' }}
            title="View delivered items"
          >
            <Eye size={13} /> ({o.order_items?.length || 0})
          </button>
        </td>
      ),
    },
  ], [onInspectCustomer]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Orders</span>
          <span className="admin-summary-tile__value">{summary.total}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Delivered</span>
          <span className="admin-summary-tile__value" style={{ color: 'var(--accent)' }}>{summary.delivered}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Pending / Failed</span>
          <span className="admin-summary-tile__value" style={{ color: summary.failed > 0 ? '#ef4444' : summary.pending > 0 ? '#f59e0b' : 'var(--text-mute)' }}>
            {summary.pending} / {summary.failed}
          </span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Delivered Revenue</span>
          <span className="admin-summary-tile__value" style={{ color: 'var(--accent)' }}>৳{summary.revenue.toLocaleString()}</span>
        </div>
      </div>

      <AdminDataTable
        title="Orders"
        data={orders}
        getRowKey={o => o.id}
        columns={columns}
        initialSortKey="created_at"
        initialSortDir="desc"
        initialPageSize={25}
        minWidth={700}
        emptyText="No orders matched."
        searchPlaceholder="Search order ID (e.g. #A1B2C3), user email, product, or key..."
        filterOptions={[
          { key: 'all', label: 'all' },
          { key: 'delivered', label: 'delivered' },
          { key: 'completed', label: 'completed' },
          { key: 'pending', label: 'pending' },
          { key: 'failed', label: 'failed' },
        ]}
        getFilterValue={o => o.status || ''}
        matchesSearch={(o, q, idQ) => {
          const itemLabel = getItemLabel(o).toLowerCase();
          const stockMatch = (o.order_items || []).some((oi: any) => {
            const s = oi.stock_items;
            return s?.key_value?.toLowerCase().includes(q) || s?.username?.toLowerCase().includes(q);
          });
          const shortCode = o.id ? o.id.slice(-6).toLowerCase() : '';
          return (
            Boolean(idQ && (o.id?.toLowerCase().includes(idQ) || shortCode.includes(idQ))) ||
            Boolean(o.id?.toLowerCase().includes(q)) ||
            Boolean(o.users?.email?.toLowerCase().includes(q)) ||
            Boolean(o.users?.display_name?.toLowerCase().includes(q)) ||
            itemLabel.includes(q) ||
            stockMatch
          );
        }}
      />

      {detailOrder && (
        <Modal title={`Order #${detailOrder.id.slice(-6).toUpperCase()}`} onClose={() => setDetailOrder(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.8rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass)', border: '1px solid var(--line)', borderRadius: 11, color: 'var(--text-dim)' }}>
              <div>Buyer: <strong>{detailOrder.users?.email || detailOrder.user_id}</strong></div>
              <div style={{ marginTop: 3 }}>Item: <strong>{getItemLabel(detailOrder)}</strong></div>
              <div style={{ marginTop: 3 }}>Source: <strong>{detailOrder.source}</strong> · Status: <strong>{detailOrder.status}</strong></div>
              <div style={{ marginTop: 3 }}>Paid: <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>৳{Number(detailOrder.amount_paid).toLocaleString()}</strong></div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span style={{ fontWeight: 700, fontSize: '0.75rem', color: 'var(--text-mute)', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
                Delivered Stock ({detailOrder.order_items?.length || 0})
              </span>
              {(detailOrder.order_items?.length || 0) > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const allVals = (detailOrder.order_items || []).map((oi: any) => {
                      const s = oi.stock_items;
                      return s ? (s.item_type === 'credential' ? `${s.username || ''}:${s.password || ''}` : s.key_value) : '';
                    }).filter(Boolean).join('\n');
                    if (allVals) handleCopy('all-items', allVals);
                  }}
                  className="btn-ghost"
                  style={{ padding: '0.26rem 0.55rem', fontSize: '0.68rem' }}
                >
                  {copiedId === 'all-items' ? <Check size={11} /> : <Copy size={11} />} Copy All
                </button>
              )}
            </div>

            {(detailOrder.order_items || []).map((oi: any) => {
              const s = oi.stock_items;
              const val = s ? (s.item_type === 'credential' ? `${s.username || ''}:${s.password || ''}` : s.key_value) : 'Unavailable';
              const isCopied = copiedId === oi.id;
              return (
                <div key={oi.id} style={{ padding: '0.65rem 0.8rem', background: 'var(--input-bg)', border: '1px solid var(--line)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.64rem', color: 'var(--text-mute)' }}>{s?.item_type || 'item'}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--accent)', wordBreak: 'break-all', marginTop: 2 }}>{val}</div>
                  </div>
                  {s && (
                    <button
                      type="button"
                      onClick={() => handleCopy(oi.id, val)}
                      aria-label="Copy delivered value"
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 8,
                        border: `1px solid ${isCopied ? 'var(--accent-g)' : 'var(--line-2)'}`,
                        background: isCopied ? 'var(--accent-s)' : 'var(--bg-1)',
                        color: isCopied ? 'var(--accent)' : 'var(--text-dim)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      {isCopied ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  )}
                </div>
              );
            })}

            {(!detailOrder.order_items || detailOrder.order_items.length === 0) && (
              <div style={{ color: 'var(--text-mute)', fontSize: '0.76rem' }}>No delivered items recorded for this order.</div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export function AdminRequestsTab({
  requests,
  pendingCount,
  onReload,
}: {
  requests: any[];
  pendingCount: number;
  onReload: () => void;
}) {
  const { showSuccess, showError } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done' | 'rejected'>('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [busyId, setBusyId] = useState<string | null>(null);

  const summary = useMemo(() => {
    let done = 0;
    let rejected = 0;
    requests.forEach(r => {
      if (r.stat === 'done' || r.stat === 'fulfilled') done += 1;
      else if (r.stat === 'rejected') rejected += 1;
    });
    return { total: requests.length, pending: pendingCount, done, rejected };
  }, [requests, pendingCount]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter(r => {
      const isPending = r.stat === 'open' || r.stat === 'pending';
      const isDone = r.stat === 'done' || r.stat === 'fulfilled';
      if (statusFilter === 'pending' && !isPending) return false;
      if (statusFilter === 'done' && !isDone) return false;
      if (statusFilter === 'rejected' && r.stat !== 'rejected') return false;
      if (!q) return true;
      return (
        Boolean(r.product_name?.toLowerCase().includes(q)) ||
        Boolean(r.users?.email?.toLowerCase().includes(q)) ||
        Boolean(r.note?.toLowerCase().includes(q))
      );
    });
  }, [requests, search, statusFilter]);

  const paged = useMemo(
    () => filtered.slice(page * pageSize, (page + 1) * pageSize),
    [filtered, page, pageSize],
  );

  const updateReq = async (id: string, stat: 'done' | 'rejected') => {
    setBusyId(id);
    try {
      const { error } = await supabase
        .from('stock_requests')
        .update({ stat, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
      showSuccess(stat === 'done' ? 'Marked done' : 'Request rejected');
      onReload();
    } catch (err: any) {
      showError(err.message || 'Failed to update request');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="admin-summary-strip">
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Total Requests</span>
          <span className="admin-summary-tile__value">{summary.total}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Pending</span>
          <span className="admin-summary-tile__value" style={{ color: summary.pending > 0 ? '#f59e0b' : 'var(--accent)' }}>{summary.pending}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Done</span>
          <span className="admin-summary-tile__value" style={{ color: 'var(--accent)' }}>{summary.done}</span>
        </div>
        <div className="admin-summary-tile">
          <span className="admin-summary-tile__label">Rejected</span>
          <span className="admin-summary-tile__value" style={{ color: summary.rejected > 0 ? '#ef4444' : 'var(--text-mute)' }}>{summary.rejected}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)' }} />
          <input
            style={{ ...inp, paddingLeft: '2.25rem' }}
            type="text"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            placeholder="Search requested product, user email, or note..."
          />
        </div>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          {(['all', 'pending', 'done', 'rejected'] as const).map(st => (
            <button
              key={st}
              type="button"
              onClick={() => { setStatusFilter(st); setPage(0); }}
              className={`cat-pill ${statusFilter === st ? 'active' : ''}`}
            >
              {st === 'all' ? `All (${summary.total})` : st === 'pending' ? `Pending (${summary.pending})` : st === 'done' ? `Done (${summary.done})` : `Rejected (${summary.rejected})`}
            </button>
          ))}
        </div>
      </div>

      <div className="admin-surface-card">
        <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {paged.map((r: any) => {
            const isPending = r.stat === 'open' || r.stat === 'pending';
            const badge = r.stat === 'done' || r.stat === 'fulfilled'
              ? { cls: 'badge-green', label: r.stat === 'fulfilled' ? 'Fulfilled' : 'Done' }
              : r.stat === 'rejected'
                ? { cls: 'badge-red', label: 'Rejected' }
                : { cls: 'badge-yellow', label: 'Pending' };

            return (
              <div key={r.id} style={{ padding: '1rem 1.05rem', background: 'var(--input-bg)', border: '1px solid var(--line)', borderRadius: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', marginBottom: r.note ? '0.4rem' : 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <span className={`badge ${badge.cls}`} style={{ marginBottom: 4 }}>{badge.label}</span>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text)' }}>{r.product_name}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-mute)', marginTop: 2 }}>
                      {r.users?.email || 'Unknown user'} · {new Date(r.created_at).toLocaleString()}
                    </div>
                  </div>
                  {isPending && (
                    <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => updateReq(r.id, 'done')}
                        className="btn-accent"
                        style={{ fontSize: '0.68rem', padding: '0.4rem 0.7rem' }}
                      >
                        <CheckCircle size={12} /> Done
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => updateReq(r.id, 'rejected')}
                        className="btn-ghost"
                        style={{ fontSize: '0.68rem', padding: '0.4rem 0.65rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.28)' }}
                      >
                        <XCircle size={12} /> Reject
                      </button>
                    </div>
                  )}
                </div>
                {r.note && <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)', lineHeight: 1.45 }}>{r.note}</div>}
              </div>
            );
          })}
          {paged.length === 0 && (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.8rem' }}>
              No stock requests matched.
            </div>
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
    </div>
  );
}
