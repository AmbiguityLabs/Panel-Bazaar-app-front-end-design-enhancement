import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, X } from 'lucide-react';

export function Modal({
  title,
  onClose,
  maxWidth = 520,
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.125rem', borderBottom: '1px solid var(--line)', position: 'sticky', top: 0, background: 'var(--modal-bg)', zIndex: 2 }}>
          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text)' }}>{title}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ width: 32, height: 32, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}
          >
            <X size={16} />
          </button>
        </div>
        <div style={{ padding: '1.125rem' }}>{children}</div>
      </div>
    </div>
  );
}

export interface SubTabItem<T extends string> {
  key: T;
  label: string;
  badge?: number;
  icon?: React.ReactNode;
}

export function SubTabs<T extends string>({
  items,
  active,
  onChange,
}: {
  items: SubTabItem<T>[];
  active: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="admin-subtabs scrollbar-none">
      {items.map(item => {
        const isActive = item.key === active;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`admin-subtab ${isActive ? 'active' : ''}`}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className={`badge ${isActive ? 'badge-green' : 'badge-yellow'}`} style={{ padding: '0.1rem 0.42rem' }}>
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const inp: React.CSSProperties = {
  width: '100%',
  padding: '0.7rem 0.875rem',
  background: 'var(--input-bg)',
  border: '1px solid var(--line-2)',
  borderRadius: 11,
  color: 'var(--text)',
  fontFamily: 'inherit',
  fontSize: 14,
  outline: 'none',
};

export const ta: React.CSSProperties = { ...inp, resize: 'vertical', minHeight: 110, lineHeight: 1.6 };
export const sel: React.CSSProperties = { ...inp };

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <label style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-mute)', fontFamily: 'var(--font-mono)' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

export type SortDir = 'asc' | 'desc';

export function SortTh({
  label,
  active,
  dir,
  onClick,
  align = 'left',
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align?: 'left' | 'right';
}) {
  return (
    <th style={{ textAlign: align }}>
      <button
        type="button"
        onClick={onClick}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.3rem',
          background: 'none',
          border: 'none',
          padding: '0.2rem 0',
          cursor: 'pointer',
          font: 'inherit',
          letterSpacing: 'inherit',
          textTransform: 'inherit',
          color: active ? 'var(--accent)' : 'inherit',
        }}
      >
        {label}
        {active ? (
          dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />
        ) : (
          <ArrowUpDown size={11} style={{ opacity: 0.45 }} />
        )}
      </button>
    </th>
  );
}

export function PaginationBar({
  page,
  pageSize,
  totalItems,
  pageSizeOptions = [25, 50, 100],
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  pageSizeOptions?: number[];
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = totalItems === 0 ? 0 : page * pageSize + 1;
  const end = Math.min(totalItems, (page + 1) * pageSize);

  const pageNumbers: number[] = [];
  const maxVisible = 5;
  let fromPage = Math.max(0, page - Math.floor(maxVisible / 2));
  const toPage = Math.min(totalPages - 1, fromPage + maxVisible - 1);
  if (toPage - fromPage + 1 < maxVisible) {
    fromPage = Math.max(0, toPage - maxVisible + 1);
  }
  for (let i = fromPage; i <= toPage; i++) pageNumbers.push(i);

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.75rem 1rem',
        borderTop: '1px solid var(--line)',
        background: 'var(--bg-2)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-mute)' }}>
          Showing {start}–{end} of {totalItems}
        </span>
        <select
          aria-label="Rows per page"
          value={pageSize}
          onChange={e => onPageSizeChange(Number(e.target.value))}
          style={{
            padding: '0.28rem 0.5rem',
            background: 'var(--input-bg)',
            border: '1px solid var(--line-2)',
            borderRadius: 8,
            color: 'var(--text-dim)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.68rem',
            outline: 'none',
            cursor: 'pointer',
          }}
        >
          {pageSizeOptions.map(n => (
            <option key={n} value={n}>{n} / page</option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPageChange(Math.max(0, page - 1))}
          className="btn-ghost"
          style={{ padding: '0.32rem 0.55rem', fontSize: '0.68rem', opacity: page === 0 ? 0.45 : 1 }}
        >
          <ChevronLeft size={13} /> Prev
        </button>

        {pageNumbers.map(n => (
          <button
            key={n}
            type="button"
            onClick={() => onPageChange(n)}
            className={n === page ? 'btn-accent' : 'btn-ghost'}
            style={{ padding: '0.32rem 0.6rem', fontSize: '0.68rem', minWidth: 30, fontFamily: 'var(--font-mono)' }}
          >
            {n + 1}
          </button>
        ))}

        <button
          type="button"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages - 1, page + 1))}
          className="btn-ghost"
          style={{ padding: '0.32rem 0.55rem', fontSize: '0.68rem', opacity: page + 1 >= totalPages ? 0.45 : 1 }}
        >
          Next <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

export { AdminDataTable } from './AdminDataTable';
export type { AdminTableColumn, AdminTableFilterOption } from './AdminDataTable';

