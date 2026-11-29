export type AdminSection =
  | 'overview'
  | 'categories'
  | 'products'
  | 'packages'
  | 'stock'
  | 'bundles'
  | 'orders'
  | 'requests'
  | 'topups'
  | 'users'
  | 'transactions'
  | 'settings';

export type AdminNavGroup = 'Overview' | 'Catalog & Stock' | 'Sales' | 'Finance' | 'System';

export interface QuickRestockRequest {
  packageId: string;
  nonce: number;
}

export interface StockFocusRequest {
  categoryName?: string;
  productId?: string;
  packageId?: string;
  view?: 'matrix' | 'vault';
  nonce: number;
}

export interface ProductFilterFocus {
  categoryName?: string;
  nonce: number;
}
