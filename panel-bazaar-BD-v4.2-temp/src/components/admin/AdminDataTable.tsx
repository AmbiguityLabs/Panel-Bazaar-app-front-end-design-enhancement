import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PaginationBar, SortDir, SortTh, inp } from './AdminShared';

export interface AdminTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  defaultSortDir?: SortDir;
  sortValue?: (row: T) => string | number | Date | null | undefined;
  render: (row: T) => React.ReactNode;
}

export interface AdminTableFilterOption {
  key: string;
  label: string;
}

interface AdminDataTableProps<T> {
  title?: React.ReactNode;
  headerExtra?: React.ReactNode;
  data: T[];
  getRowKey: (row: T) => string;
  columns: AdminTableColumn<T>[];
  searchPlaceholder?: string;
  matchesSearch?: (row: T, query: string, normalizedIdQuery: string) => boolean;
  filterOptions?: AdminTableFilterOption[];
  getFilterValue?: (row: T) => string;
  initialFilter?: string;
  initialSortKey?: string;
  initialSortDir?: SortDir;
  initialPageSize?: number;
  pageSizeOptions?: number[];
  minWidth?: number;
  emptyText?: string;
}

function toComparable(val: string | number | Date | null | undefined): string | number {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.getTime();
  return val;
}

export function AdminDataTable<T>({
  title,
  headerExtra,
  data,
  getRowKey,
  columns,
  searchPlaceholder = 'Search...',
  matchesSearch,
  filterOptions,
  getFilterValue,
  initialFilter = 'all',
  initialSortKey,
  initialSortDir = 'desc',
  initialPageSize = 25,
  pageSizeOptions = [10, 25, 50, 100],
  minWidth = 680,
  emptyText = 'No records matched.',
}: AdminDataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [sortKey, setSortKey] = useState<string | null>(
    initialSortKey ?? columns.find(c => c.sortable)?.key ?? null,
  );
  const [sortDir, setSortDir] = useState<SortDir>(initialSortDir);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);

  useEffect(() => {
    setPage(0);
  }, [search, activeFilter, sortKey, sortDir, pageSize]);

  const sortedAndFiltered = useMemo(() => {
    const rawQuery = search.trim().toLowerCase();
    const idQuery = rawQuery.replace(/^#/, '');

    const filtered = data.filter(row => {
      if (filterOptions && getFilterValue && activeFilter !== 'all') {
        if (getFilterValue(row) !== activeFilter) return false;
      }
      if (!rawQuery) return true;
      if (matchesSearch) return matchesSearch(row, rawQuery, idQuery);
      return true;
    });

    if (!sortKey) return filtered;
    const col = columns.find(c => c.key === sortKey);
    if (!col || !col.sortValue) return filtered;

    const dir = sortDir === 'asc' ? 1 : -1;
    const extractor = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = toComparable(extractor(a));
      const bv = toComparable(extractor(b));
      if (typeof av === 'number' && typeof bv === 'number') {
        return (av - bv) * dir;
      }
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [data, search, activeFilter, filterOptions, getFilterValue, matchesSearch, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedAndFiltered.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);

  useEffect(() => {
    if (safePage !== page) setPage(safePage);
  }, [safePage, page]);

  const pagedRows = useMemo(
    () => sortedAndFiltered.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [sortedAndFiltered, safePage, pageSize],
  );

  const handleSort = (col: AdminTableColumn<T>) => {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(col.key);
      setSortDir(col.defaultSortDir ?? 'asc');
    }
  };

  return (
    <div>
      {(title || headerExtra || (filterOptions && filterOptions.length > 0)) && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.75rem',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.875rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {title && (
              <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text)' }}>
                {title} ({sortedAndFiltered.length})
              </span>
            )}
            {headerExtra}
          </div>

          {filterOptions && filterOptions.length > 0 && (
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {filterOptions.map(opt => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setActiveFilter(opt.key)}
                  className={`cat-pill ${activeFilter === opt.key ? 'active' : ''}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {matchesSearch && (
        <div style={{ position: 'relative', marginBottom: '0.875rem' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-mute)',
              pointerEvents: 'none',
            }}
          />
          <input
            style={{ ...inp, paddingLeft: '2.25rem', paddingRight: search ? '2.25rem' : '0.875rem' }}
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                padding: 4,
                cursor: 'pointer',
                color: 'var(--text-mute)',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      <div style={{ background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 16, overflow: 'hidden' }}>
        <div className="table-wrap" style={{ borderRadius: 0 }}>
          <table className="lumen-table" style={{ minWidth }}>
            <thead>
              <tr>
                {columns.map(col =>
                  col.sortable ? (
                    <SortTh
                      key={col.key}
                      label={col.label}
                      active={sortKey === col.key}
                      dir={sortDir}
                      align={col.align}
                      onClick={() => handleSort(col)}
                    />
                  ) : (
                    <th key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                      {col.label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {pagedRows.map(row => (
                <tr key={getRowKey(row)}>
                  {columns.map(col => (
                    <React.Fragment key={col.key}>{col.render(row)}</React.Fragment>
                  ))}
                </tr>
              ))}
              {pagedRows.length === 0 && (
                <tr>
                  <td colSpan={columns.length} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-mute)' }}>
                    {emptyText}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={safePage}
          pageSize={pageSize}
          totalItems={sortedAndFiltered.length}
          pageSizeOptions={pageSizeOptions}
          onPageChange={setPage}
          onPageSizeChange={n => {
            setPageSize(n);
            setPage(0);
          }}
        />
      </div>
    </div>
  );
}
