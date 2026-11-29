/**
 * Admin Dashboard — Single Unified Header & 12 Separated Management Sections
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Announcement, Category, Package, Product } from '../types';
import {
  AdminNavGroup,
  AdminSection,
  ProductFilterFocus,
  QuickRestockRequest,
  StockFocusRequest,
} from '../components/admin/adminTypes';
import { AdminOverviewWorkspace } from '../components/admin/AdminOverviewWorkspace';
import { AdminCategoriesSection } from '../components/admin/AdminCategoriesSection';
import { AdminProductsSection } from '../components/admin/AdminProductsSection';
import { AdminPackagesSection } from '../components/admin/AdminPackagesSection';
import { AdminStockSection } from '../components/admin/AdminStockSection';
import { AdminBundlesTab } from '../components/admin/AdminBundlesTab';
import { AdminOrdersTab, AdminRequestsTab } from '../components/admin/AdminOrdersStockTabs';
import { AdminTopupsTab, AdminTransactionsTab, AdminUsersTab } from '../components/admin/AdminUsersFinanceTabs';
import { AdminSettingsWorkspace } from '../components/admin/AdminSettingsWorkspace';
import {
  AlertTriangle, ArrowLeft, BarChart3, Boxes, CreditCard, Database,
  HelpCircle, Layers, Menu, Moon, Package as PkgIcon, Receipt, RefreshCw,
  ShoppingBag, Sparkles, Sun, Tag, Users, X,
} from 'lucide-react';

interface SectionNavItem {
  key: AdminSection;
  group: AdminNavGroup;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}

const NAV_GROUPS: AdminNavGroup[] = ['Overview', 'Catalog & Stock', 'Sales', 'Finance', 'System'];

const SECTIONS: SectionNavItem[] = [
  {
    key: 'overview',
    group: 'Overview',
    label: 'Command Center',
    subtitle: 'Store KPIs, pending queue, low-stock alerts & category health',
    icon: <BarChart3 size={16} />,
  },
  {
    key: 'categories',
    group: 'Catalog & Stock',
    label: 'Categories',
    subtitle: 'Organize storefront categories and track category inventory',
    icon: <Tag size={16} />,
  },
  {
    key: 'products',
    group: 'Catalog & Stock',
    label: 'Products',
    subtitle: 'Manage products, thumbnails, visibility & bulk actions',
    icon: <Layers size={16} />,
  },
  {
    key: 'packages',
    group: 'Catalog & Stock',
    label: 'Packages & Pricing',
    subtitle: 'Duration tiers, inline pricing updates & package availability',
    icon: <PkgIcon size={16} />,
  },
  {
    key: 'stock',
    group: 'Catalog & Stock',
    label: 'Stock Vault',
    subtitle: 'Slot matrix, key & login vault, and bulk restock',
    icon: <Database size={16} />,
  },
  {
    key: 'bundles',
    group: 'Catalog & Stock',
    label: 'Bundles',
    subtitle: 'Multi-product bundle offers, discounts & stock checks',
    icon: <Boxes size={16} />,
  },
  {
    key: 'orders',
    group: 'Sales',
    label: 'Orders',
    subtitle: 'Customer orders, delivered keys & order inspection',
    icon: <ShoppingBag size={16} />,
  },
  {
    key: 'requests',
    group: 'Sales',
    label: 'Stock Requests',
    subtitle: 'Customer product requests & fulfillment triage',
    icon: <HelpCircle size={16} />,
  },
  {
    key: 'topups',
    group: 'Finance',
    label: 'Topup Queue',
    subtitle: 'Approve or reject wallet topup sessions',
    icon: <CreditCard size={16} />,
  },
  {
    key: 'users',
    group: 'Finance',
    label: 'Customers',
    subtitle: 'User accounts, Customer 360° activity & wallet adjustments',
    icon: <Users size={16} />,
  },
  {
    key: 'transactions',
    group: 'Finance',
    label: 'Ledger',
    subtitle: 'Complete credit, purchase, bonus & refund ledger',
    icon: <Receipt size={16} />,
  },
  {
    key: 'settings',
    group: 'System',
    label: 'Settings',
    subtitle: 'Store branding, accent color & announcements',
    icon: <Sparkles size={16} />,
  },
];

export default function AdminDashboard() {
  const { dbUser, loading: authLoading, fetchSiteSettings } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showError } = useToast();
  const showErrorRef = React.useRef(showError);
  showErrorRef.current = showError;

  const [section, setSection] = useState<AdminSection>('overview');
  const [productFocus, setProductFocus] = useState<ProductFilterFocus | null>(null);
  const [stockFocus, setStockFocus] = useState<StockFocusRequest | null>(null);
  const [quickRestockTarget, setQuickRestockTarget] = useState<QuickRestockRequest | null>(null);
  const [inspectUserId, setInspectUserId] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const [products, setProducts] = useState<Product[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [bundles, setBundles] = useState<any[]>([]);
  const [stockCounts, setStockCounts] = useState<Record<string, number>>({});
  const [stockAvailCount, setStockAvailCount] = useState(0);
  const [stockSoldCount, setStockSoldCount] = useState(0);
  const [orders, setOrders] = useState<any[]>([]);
  const [topups, setTopups] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [brandName, setBrandName] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [brandColor, setBrandColor] = useState('#10b981');

  const triggerReload = () => setReload(r => r + 1);

  useEffect(() => {
    if (!dbUser || dbUser.role !== 'admin') return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [
          { data: p },
          { data: pk },
          { data: bnd },
          { data: stkCntRows },
          { count: availCnt },
          { count: soldCnt },
          { data: o },
          { data: tp },
          { data: us },
          { data: tx },
          { data: r },
          { data: ss },
          { data: cats },
          { data: anns },
        ] = await Promise.all([
          supabase.from('products').select('*').order('sort_order', { ascending: true }),
          supabase.from('packages').select('*').order('days', { ascending: true }),
          supabase.from('custom_bundles').select('*, bundle_components(id, package_id, packages:package_id(days, price, products:product_id(name)))').order('created_at', { ascending: false }),
          supabase.rpc('get_stock_counts'),
          supabase.from('stock_items').select('*', { count: 'exact', head: true }).eq('is_sold', false),
          supabase.from('stock_items').select('*', { count: 'exact', head: true }).eq('is_sold', true),
          supabase.from('orders').select('id,user_id,source,package_id,bundle_id,amount_paid,status:stat,created_at,delivered_at,users:user_id(email,display_name),packages:package_id(days,products:product_id(name)),custom_bundles:bundle_id(name),order_items(id,stock_items:stock_item_id(item_type,key_value,username,password))').order('created_at', { ascending: false }).limit(1000),
          supabase.from('topup_sessions').select('*, users:user_id(email,display_name)').order('created_at', { ascending: false }).limit(500),
          supabase.from('users').select('*').order('created_at', { ascending: false }),
          supabase.from('transactions').select('*, users:user_id(email,display_name)').order('created_at', { ascending: false }).limit(1000),
          supabase.from('stock_requests').select('*, users:user_id(email)').order('created_at', { ascending: false }),
          supabase.from('site_settings').select('*'),
          supabase.from('categories').select('*').order('sort_order', { ascending: true }),
          supabase.from('announcements').select('*').order('created_at', { ascending: false }),
        ]);
        if (cancelled) return;
        const countsMap: Record<string, number> = {};
        (stkCntRows || []).forEach((row: any) => {
          countsMap[row.package_id] = Number(row.available_count) || 0;
        });
        setProducts(p || []);
        setPackages(pk || []);
        setBundles(bnd || []);
        setStockCounts(countsMap);
        setStockAvailCount(availCnt || 0);
        setStockSoldCount(soldCnt || 0);
        setOrders(o || []);
        setTopups(tp || []);
        setUsersList(us || []);
        setTransactions(tx || []);
        setRequests(r || []);
        setCategories(cats || []);
        setAnnouncements(anns || []);
        if (ss?.length) {
          const row = ss[0];
          if ('site_name' in row) {
            setBrandName(row.site_name || '');
            setBrandLogo(row.site_logo_url || '');
            setBrandColor(row.primary_color || '#10b981');
          } else {
            ss.forEach((x: any) => {
              if (x.key === 'site_name') setBrandName(x.value || '');
              if (x.key === 'site_logo_url') setBrandLogo(x.value || '');
              if (x.key === 'primary_color') setBrandColor(x.value || '#10b981');
            });
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          const msg = err?.message || 'Failed to load admin data';
          setLoadError(msg);
          showErrorRef.current(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [dbUser, reload]);

  const derived = useMemo(() => {
    const deliveredOrders = orders.filter(o => o.status === 'completed' || o.status === 'delivered');
    const pendingTopupsList = topups.filter(t => t.status === 'pending');
    const pendingRequestsList = requests.filter(r => r.stat === 'pending' || r.stat === 'open');
    const outPackagesCount = packages.filter(pk => pk.is_active && (stockCounts[pk.id] ?? 0) === 0).length;
    return {
      revenue: deliveredOrders.reduce((s: number, o: any) => s + (Number.isFinite(Number(o.amount_paid)) ? Number(o.amount_paid) : 0), 0),
      deliveredCount: deliveredOrders.length,
      totalWallet: usersList.reduce((s: number, u: any) => s + (Number(u.balance) || 0), 0),
      pendingTopupsList,
      pendingRequestsList,
      outPackagesCount,
    };
  }, [orders, usersList, topups, requests, packages, stockCounts]);

  const handleNavigate = (targetSection: AdminSection) => {
    setSection(targetSection);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCategoryProducts = (categoryName: string) => {
    setProductFocus({ categoryName, nonce: Date.now() });
    setSection('products');
    setMobileMenuOpen(false);
  };

  const handleOpenCategoryStock = (categoryName: string) => {
    setStockFocus({ categoryName, view: 'matrix', nonce: Date.now() });
    setSection('stock');
    setMobileMenuOpen(false);
  };

  const handleOpenProductStock = (productId: string) => {
    setStockFocus({ productId, view: 'matrix', nonce: Date.now() });
    setSection('stock');
    setMobileMenuOpen(false);
  };

  const handleInspectStock = (packageId: string) => {
    setStockFocus({ packageId, view: 'vault', nonce: Date.now() });
    setSection('stock');
    setMobileMenuOpen(false);
  };

  const handleQuickRestock = (packageId: string) => {
    setSection('stock');
    setQuickRestockTarget({ packageId, nonce: Date.now() });
    setMobileMenuOpen(false);
  };

  const handleInspectCustomer = (userId: string) => {
    setSection('users');
    setInspectUserId(userId);
    setMobileMenuOpen(false);
  };

  const getBadgeCount = (key: AdminSection): { count: number; cls: string } | null => {
    if (key === 'requests' && derived.pendingRequestsList.length > 0) {
      return { count: derived.pendingRequestsList.length, cls: 'badge-yellow' };
    }
    if (key === 'topups' && derived.pendingTopupsList.length > 0) {
      return { count: derived.pendingTopupsList.length, cls: 'badge-yellow' };
    }
    if (key === 'stock' && derived.outPackagesCount > 0) {
      return { count: derived.outPackagesCount, cls: 'badge-red' };
    }
    return null;
  };

  const activeMeta = SECTIONS.find(s => s.key === section) || SECTIONS[0];

  if (authLoading || !dbUser || dbUser.role !== 'admin' || loading) {
    return (
      <div className="admin-root" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <RefreshCw size={28} color="var(--accent)" style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-mute)' }}>
            Loading Admin Console…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter admin-root">
      {/* ── Single Clean Unified Header ── */}
      <header className="admin-header">
        <div className="admin-header__inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="admin-mobile-menu-btn"
              aria-label="Open admin navigation"
            >
              <Menu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {brandName || 'Panel Bazaar BD'}
                </span>
                <span className="badge badge-green">Admin</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              style={{ width: 36, height: 36, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              onClick={triggerReload}
              aria-label="Refresh data"
              style={{ width: 36, height: 36, background: 'var(--glass)', border: '1px solid var(--line-2)', borderRadius: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-dim)' }}
            >
              <RefreshCw size={15} />
            </button>
            <Link
              to="/"
              className="btn-ghost"
              style={{ padding: '0.45rem 0.8rem', fontSize: '0.75rem', textDecoration: 'none' }}
            >
              <ArrowLeft size={14} /> Store
            </Link>
          </div>
        </div>
      </header>

      <div className="admin-shell">
        {/* ── Desktop Sidebar ── */}
        <aside className="admin-sidebar">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            {NAV_GROUPS.map(group => {
              const items = SECTIONS.filter(s => s.group === group);
              return (
                <div key={group} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <div className="admin-nav-group-label">{group}</div>
                  {items.map(item => {
                    const badge = getBadgeCount(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleNavigate(item.key)}
                        className={`admin-nav-item ${section === item.key ? 'active' : ''}`}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                          {item.icon}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                        </span>
                        {badge && <span className={`badge ${badge.cls}`}>{badge.count}</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </aside>

        {/* ── Main Content Area ── */}
        <main className="admin-main">
          {/* Clean Section Heading */}
          <div className="admin-section-intro">
            <div>
              <h1 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <span style={{ color: 'var(--accent)', display: 'inline-flex' }}>{activeMeta.icon}</span>
                {activeMeta.label}
              </h1>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: 'var(--text-mute)' }}>
                {activeMeta.subtitle}
              </p>
            </div>
          </div>

          {loadError && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.85rem 1rem',
                borderRadius: 12,
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                color: '#ef4444',
                fontSize: '0.8rem',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={15} /> {loadError}
              </span>
              <button type="button" onClick={triggerReload} className="btn-ghost" style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)' }}>
                Retry
              </button>
            </div>
          )}

          {/* Active Section */}
          {section === 'overview' && (
            <AdminOverviewWorkspace
              revenue={derived.revenue}
              deliveredOrdersCount={derived.deliveredCount}
              totalOrdersCount={orders.length}
              availableStock={stockAvailCount}
              soldStock={stockSoldCount}
              totalWalletBalance={derived.totalWallet}
              usersCount={usersList.length}
              categories={categories}
              pendingTopupsList={derived.pendingTopupsList}
              pendingRequestsList={derived.pendingRequestsList}
              orders={orders}
              products={products}
              packages={packages}
              stockCounts={stockCounts}
              onNavigate={handleNavigate}
              onOpenCategoryProducts={handleOpenCategoryProducts}
              onOpenCategoryStock={handleOpenCategoryStock}
              onQuickRestock={handleQuickRestock}
              onInspectCustomer={handleInspectCustomer}
              onReload={triggerReload}
            />
          )}

          {section === 'categories' && (
            <AdminCategoriesSection
              categories={categories}
              products={products}
              packages={packages}
              stockCounts={stockCounts}
              onOpenCategoryProducts={handleOpenCategoryProducts}
              onOpenCategoryStock={handleOpenCategoryStock}
              onReload={triggerReload}
            />
          )}

          {section === 'products' && (
            <AdminProductsSection
              categories={categories}
              products={products}
              packages={packages}
              stockCounts={stockCounts}
              productFocus={productFocus}
              onOpenProductStock={handleOpenProductStock}
              onReload={triggerReload}
            />
          )}

          {section === 'packages' && (
            <AdminPackagesSection
              categories={categories}
              products={products}
              packages={packages}
              stockCounts={stockCounts}
              onQuickRestock={handleQuickRestock}
              onInspectStock={handleInspectStock}
              onReload={triggerReload}
            />
          )}

          {section === 'stock' && (
            <AdminStockSection
              categories={categories}
              products={products}
              packages={packages}
              stockCounts={stockCounts}
              availableCount={stockAvailCount}
              soldCount={stockSoldCount}
              reloadTrigger={reload}
              quickRestockTarget={quickRestockTarget}
              stockFocus={stockFocus}
              onReload={triggerReload}
            />
          )}

          {section === 'bundles' && (
            <AdminBundlesTab
              bundles={bundles}
              packages={packages}
              products={products}
              stockCounts={stockCounts}
              onReload={triggerReload}
            />
          )}

          {section === 'orders' && (
            <AdminOrdersTab
              orders={orders}
              onInspectCustomer={handleInspectCustomer}
            />
          )}

          {section === 'requests' && (
            <AdminRequestsTab
              requests={requests}
              pendingCount={derived.pendingRequestsList.length}
              onReload={triggerReload}
            />
          )}

          {section === 'topups' && (
            <AdminTopupsTab
              topups={topups}
              onInspectCustomer={handleInspectCustomer}
              onReload={triggerReload}
            />
          )}

          {section === 'users' && (
            <AdminUsersTab
              currentUserId={dbUser.id}
              users={usersList}
              orders={orders}
              topups={topups}
              transactions={transactions}
              inspectUserId={inspectUserId}
              onClearInspectUser={() => setInspectUserId(null)}
              onReload={triggerReload}
            />
          )}

          {section === 'transactions' && (
            <AdminTransactionsTab
              transactions={transactions}
              onInspectCustomer={handleInspectCustomer}
            />
          )}

          {section === 'settings' && (
            <AdminSettingsWorkspace
              initialBrandName={brandName}
              initialBrandLogo={brandLogo}
              initialBrandColor={brandColor}
              announcements={announcements}
              onRefreshSiteSettings={fetchSiteSettings}
              onReload={triggerReload}
            />
          )}
        </main>
      </div>

      {/* ── Mobile Slide-over Drawer ── */}
      {mobileMenuOpen && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setMobileMenuOpen(false); }}
          style={{ position: 'fixed', inset: 0, zIndex: 210, background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(4px)', display: 'flex' }}
        >
          <div style={{ width: 'min(300px, 85vw)', height: '100%', background: 'var(--bg-1)', borderRight: '1px solid var(--line)', padding: '1.1rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.85rem', borderBottom: '1px solid var(--line)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text)' }}>{brandName || 'Panel Bazaar BD'}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6rem', color: 'var(--accent)', letterSpacing: '0.08em' }}>ADMIN NAVIGATION</div>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation" style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--glass)', border: '1px solid var(--line-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>

            {NAV_GROUPS.map(group => {
              const items = SECTIONS.filter(s => s.group === group);
              return (
                <div key={group} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <div className="admin-nav-group-label">{group}</div>
                  {items.map(item => {
                    const badge = getBadgeCount(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleNavigate(item.key)}
                        className={`admin-nav-item ${section === item.key ? 'active' : ''}`}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>{item.icon} {item.label}</span>
                        {badge && <span className={`badge ${badge.cls}`}>{badge.count}</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--line)' }}>
              <Link to="/" onClick={() => setMobileMenuOpen(false)} className="btn-ghost" style={{ width: '100%', padding: '0.6rem', fontSize: '0.78rem', textDecoration: 'none' }}>
                <ArrowLeft size={14} /> Return to Storefront
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
