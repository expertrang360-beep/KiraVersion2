import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Package,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { AdminAnalyticsTab } from '../components/admin/AdminAnalyticsTab';
import { AdminCategoriesPanel } from '../components/admin/AdminCategoriesPanel';
import { AdminPaymentsTab } from '../components/admin/AdminPaymentsTab';
import { AdminReviewOutreachPanel } from '../components/admin/AdminReviewOutreachPanel';
import { AdminShippingTab } from '../components/admin/AdminShippingTab';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { clearClientCache } from '../lib/clientCache';
import { formatDateShort, formatOrderStatus } from '../lib/format';
import { applyPageSeo } from '../lib/seo';
import type {
  IntegrationHealthStatus,
  OrderRecord,
  Product,
  ProductReview,
} from '../types/commerce';

export type AdminTab =
  | 'overview'
  | 'analytics'
  | 'orders'
  | 'catalog'
  | 'shipping'
  | 'payments'
  | 'reviews'
  | 'system';

interface AdminOverviewSnapshot {
  generatedAt: string;
  environment: {
    nodeEnv: string;
    mode: 'live' | 'development-fixture';
    wooStoreConfigured: boolean;
    wooRestConfigured: boolean;
    nombaConfigured: boolean;
    siteUrl: string;
    webhookUrls: {
      woocommerce: string;
      nomba: string;
    };
  };
  metrics: {
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    grossOrderVolumeNgn: number;
    totalProducts: number;
    inStockProducts: number;
    outOfStockProducts: number;
    onSaleProducts: number;
    totalCategories: number;
    shippingZonesCount: number;
    enabledPaymentMethodsCount: number;
    reviewsCount: number;
  };
  cache: {
    size: number;
    maxEntries: number;
  };
  recentOrders: OrderRecord[];
  ordersSource: 'woocommerce-rest-api' | 'storefront-ledger';
}

const TAB_ITEMS: Array<{
  id: AdminTab;
  label: string;
  heading: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    heading: 'Operations Overview',
    subtitle: 'Live order volume, catalog stock posture, payment readiness, and cache health.',
    icon: LayoutDashboard,
  },
  {
    id: 'analytics',
    label: 'Analytics & SEO',
    heading: 'Search Engine & Storefront Analytics',
    subtitle: 'Traffic funnel, top site search terms, GA4 tracking, and Search Console indexing health.',
    icon: BarChart3,
  },
  {
    id: 'orders',
    label: 'Orders',
    heading: 'Order Ledger',
    subtitle: 'Inspect customer shipping details, verify payment references, and update fulfillment.',
    icon: ShoppingBag,
  },
  {
    id: 'catalog',
    label: 'Catalog & Stock',
    heading: 'Catalog & Inventory',
    subtitle: 'Switch product categories ON/OFF for festive breaks, and adjust pricing, stock levels, and featured formulations.',
    icon: Package,
  },
  {
    id: 'shipping',
    label: 'Shipping & Zones',
    heading: 'Shipping & Delivery Zones',
    subtitle: 'Manage free-shipping thresholds, courier pricing, and WooCommerce zone imports.',
    icon: Truck,
  },
  {
    id: 'payments',
    label: 'Payment Methods',
    heading: 'Payment Channels',
    subtitle: 'Configure Nomba online gateway, direct bank transfer accounts, and Western Union.',
    icon: CreditCard,
  },
  {
    id: 'reviews',
    label: 'Reviews',
    heading: 'Customer Reviews',
    subtitle: 'Moderate published product testimonials, pending submissions, and flagged entries.',
    icon: MessageSquare,
  },
  {
    id: 'system',
    label: 'System & Setup',
    heading: 'System, Integrations & Cache',
    subtitle: 'Manage WooCommerce/Nomba diagnostics, webhook URLs, and server/browser cache.',
    icon: Database,
  },
];

const ORDER_STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'on-hold', label: 'On Hold' },
  { value: 'processing', label: 'Processing' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
];

const REVIEW_FILTERS: Array<{ value: 'all' | 'approved' | 'hold' | 'spam' | 'trash'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'approved', label: 'Approved' },
  { value: 'hold', label: 'Pending Hold' },
  { value: 'spam', label: 'Spam' },
  { value: 'trash', label: 'Removed' },
];

function statusBadgeClasses(status: string): string {
  switch (status) {
    case 'completed':
    case 'approved':
    case 'instock':
      return 'bg-[#ECFDF5] dark:bg-[#14261C] text-[#166534] dark:text-[#86EFAC] border-[#BBF7D0] dark:border-[#234730]';
    case 'processing':
      return 'bg-[#EFF6FF] dark:bg-[#172030] text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#273B59]';
    case 'pending':
    case 'on-hold':
    case 'hold':
    case 'onbackorder':
      return 'bg-[#FFFBEB] dark:bg-[#292012] text-[#92400E] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#4A3818]';
    case 'cancelled':
    case 'refunded':
    case 'failed':
    case 'outofstock':
    case 'spam':
    case 'trash':
      return 'bg-[#FEF2F2] dark:bg-[#2B1616] text-[#991B1B] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#4D2424]';
    default:
      return 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8] border-[#E2E8F0] dark:border-[#25344D]';
  }
}

export function AdminPanelPage({ initialTab = 'overview' }: { initialTab?: AdminTab }) {
  const {
    adminToken,
    adminStatus,
    adminStatusLoading,
    refreshAdminStatus,
    claimAdminPasscode,
    unlockAdminPasscode,
    lockAdminSession,
    categories,
    formatPrice,
    navigate,
    showToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Overview
  const [overview, setOverview] = useState<AdminOverviewSnapshot | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Orders
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersSource, setOrdersSource] = useState<'woocommerce-rest-api' | 'storefront-ledger'>(
    'storefront-ledger'
  );
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [orderStatusDraft, setOrderStatusDraft] = useState('');
  const [orderTxDraft, setOrderTxDraft] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  // Catalog
  const [catalogSubTab, setCatalogSubTab] = useState<'categories' | 'products'>('categories');
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [wooRestConfigured, setWooRestConfigured] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    short_description: '',
    regular_price: '',
    sale_price: '',
    stock_status: 'instock' as 'instock' | 'outofstock' | 'onbackorder',
    stock_quantity: '',
    featured: false,
  });
  const [savingProduct, setSavingProduct] = useState(false);

  // Reviews
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'approved' | 'hold' | 'spam' | 'trash'>('all');
  const [moderatingId, setModeratingId] = useState<number | null>(null);

  // System, Diagnostics & Cache
  const [diagnostics, setDiagnostics] = useState<IntegrationHealthStatus | null>(null);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [flushingCache, setFlushingCache] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Admin Panel – Kira Secret Skincare',
      description: 'Store operations dashboard for Kira Secret Skincare.',
      canonicalPath: '/admin',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    void refreshAdminStatus();
  }, [refreshAdminStatus]);

  const handleAuthExpired = useCallback(() => {
    lockAdminSession();
  }, [lockAdminSession]);

  const loadOverview = useCallback(async () => {
    if (!adminToken) return;
    setOverviewLoading(true);
    try {
      const data = await apiRequest<AdminOverviewSnapshot>('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setOverview(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load overview';
      if (msg.toLowerCase().includes('verification')) handleAuthExpired();
      showToast(msg);
    } finally {
      setOverviewLoading(false);
    }
  }, [adminToken, handleAuthExpired, showToast]);

  const loadOrders = useCallback(async () => {
    if (!adminToken) return;
    setOrdersLoading(true);
    try {
      const params = new URLSearchParams();
      if (orderStatusFilter !== 'all') params.set('status', orderStatusFilter);
      if (orderSearch.trim()) params.set('search', orderSearch.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest<{
        orders: OrderRecord[];
        source: 'woocommerce-rest-api' | 'storefront-ledger';
      }>(`/api/admin/orders${query}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setOrders(data.orders || []);
      setOrdersSource(data.source);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load orders';
      if (msg.toLowerCase().includes('verification')) handleAuthExpired();
      showToast(msg);
    } finally {
      setOrdersLoading(false);
    }
  }, [adminToken, handleAuthExpired, orderSearch, orderStatusFilter, showToast]);

  const loadCatalog = useCallback(async () => {
    if (!adminToken) return;
    setProductsLoading(true);
    try {
      const params = new URLSearchParams({ perPage: '48' });
      if (productSearch.trim()) params.set('search', productSearch.trim());
      if (productCategoryFilter) params.set('category', productCategoryFilter);
      const data = await apiRequest<{
        products: Product[];
        wooRestConfigured: boolean;
      }>(`/api/admin/products?${params.toString()}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setProducts(data.products || []);
      setWooRestConfigured(Boolean(data.wooRestConfigured));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load products';
      if (msg.toLowerCase().includes('verification')) handleAuthExpired();
      showToast(msg);
    } finally {
      setProductsLoading(false);
    }
  }, [adminToken, handleAuthExpired, productCategoryFilter, productSearch, showToast]);

  const loadReviews = useCallback(async () => {
    if (!adminToken) return;
    setReviewsLoading(true);
    try {
      const data = await apiRequest<{ reviews: ProductReview[] }>(
        `/api/admin/reviews?status=${encodeURIComponent(reviewFilter)}`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      setReviews(data.reviews || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load reviews';
      if (msg.toLowerCase().includes('verification')) handleAuthExpired();
      showToast(msg);
    } finally {
      setReviewsLoading(false);
    }
  }, [adminToken, handleAuthExpired, reviewFilter, showToast]);

  const loadDiagnostics = useCallback(async () => {
    if (!adminToken) return;
    setDiagnosticsLoading(true);
    try {
      const data = await apiRequest<IntegrationHealthStatus>('/api/admin/diagnostics', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDiagnostics(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load diagnostics';
      if (msg.toLowerCase().includes('verification')) handleAuthExpired();
      showToast(msg);
    } finally {
      setDiagnosticsLoading(false);
    }
  }, [adminToken, handleAuthExpired, showToast]);

  useEffect(() => {
    if (!adminToken || !adminStatus?.authenticated) return;
    if (activeTab === 'overview') {
      void loadOverview();
    } else if (activeTab === 'system') {
      void loadOverview();
      void loadDiagnostics();
    } else if (activeTab === 'orders') {
      void loadOrders();
    } else if (activeTab === 'catalog') {
      void loadCatalog();
    } else if (activeTab === 'reviews') {
      void loadReviews();
    }
  }, [
    activeTab,
    adminStatus?.authenticated,
    adminToken,
    loadCatalog,
    loadDiagnostics,
    loadOrders,
    loadOverview,
    loadReviews,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedOrder) setSelectedOrder(null);
        if (editingProduct) setEditingProduct(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingProduct, selectedOrder]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setUnlocking(true);
    try {
      if (adminStatus?.mode === 'unclaimed') {
        await claimAdminPasscode(passcodeInput);
      } else {
        await unlockAdminPasscode(passcodeInput);
      }
      setPasscodeInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setUnlocking(false);
    }
  };

  const openOrderInspector = (order: OrderRecord) => {
    setSelectedOrder(order);
    setOrderStatusDraft(order.status);
    setOrderTxDraft(order.transaction_id || '');
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !adminToken) return;
    setSavingOrder(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          status: orderStatusDraft,
          transactionId: orderTxDraft.trim(),
        },
      });
      setSelectedOrder(res.order);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              recentOrders: prev.recentOrders.map((o) => (o.id === res.order.id ? res.order : o)),
            }
          : prev
      );
      showToast(`Order #${res.order.number} updated`);
      void loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order');
    } finally {
      setSavingOrder(false);
    }
  };

  const openProductEditor = (product: Product) => {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      short_description: product.short_description || '',
      regular_price: product.regular_price || product.price || '0',
      sale_price: product.sale_price || '',
      stock_status: product.stock_status,
      stock_quantity:
        product.stock_quantity !== null && product.stock_quantity !== undefined
          ? String(product.stock_quantity)
          : '',
      featured: Boolean(product.featured),
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !adminToken) return;
    setSavingProduct(true);
    try {
      const res = await apiRequest<{ product: Product; syncedToWooRest: boolean }>(
        `/api/admin/products/${editingProduct.id}`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${adminToken}` },
          body: {
            name: productForm.name.trim(),
            short_description: productForm.short_description.trim(),
            regular_price: productForm.regular_price.trim(),
            sale_price: productForm.sale_price.trim(),
            stock_status: productForm.stock_status,
            stock_quantity:
              productForm.stock_quantity.trim() === ''
                ? null
                : Math.max(0, Number(productForm.stock_quantity)),
            featured: productForm.featured,
          },
        }
      );
      clearClientCache('product');
      setProducts((prev) => prev.map((p) => (p.id === res.product.id ? res.product : p)));
      setEditingProduct(null);
      showToast(
        res.syncedToWooRest
          ? `${res.product.name} updated in WooCommerce`
          : `${res.product.name} updated on storefront`
      );
      void loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleModerateReview = async (
    reviewId: number,
    nextStatus: 'approved' | 'hold' | 'spam' | 'trash'
  ) => {
    if (!adminToken) return;
    setModeratingId(reviewId);
    try {
      const res = await apiRequest<{ review: ProductReview }>(`/api/admin/reviews/${reviewId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { status: nextStatus },
      });
      clearClientCache('product-detail:');
      setReviews((prev) => {
        const updated = prev.map((r) => (r.id === res.review.id ? res.review : r));
        return reviewFilter === 'all' ? updated : updated.filter((r) => r.status === reviewFilter);
      });
      showToast(`Review marked as ${nextStatus}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update review');
    } finally {
      setModeratingId(null);
    }
  };

  const handleFlushCaches = async () => {
    if (!adminToken) return;
    setFlushingCache(true);
    try {
      const serverRes = await apiRequest<{ clearedEntries: number; flushedAt: string }>(
        '/api/admin/cache/flush',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );
      const clientCleared = clearClientCache();
      showToast(
        `Flushed ${serverRes.clearedEntries} server & ${clientCleared} browser cache entries`
      );
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to flush cache');
    } finally {
      setFlushingCache(false);
    }
  };

  const handleCopyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWebhook(label);
      setTimeout(() => setCopiedWebhook((prev) => (prev === label ? null : prev)), 2000);
      showToast(`${label} URL copied`);
    } catch {
      showToast('Copy not supported in this browser');
    }
  };

  const handleRefreshActive = () => {
    if (activeTab === 'overview' || activeTab === 'system') void loadOverview();
    else if (activeTab === 'orders') void loadOrders();
    else if (activeTab === 'catalog') void loadCatalog();
    else if (activeTab === 'reviews') void loadReviews();
    else void loadOverview();
  };

  const inputClass =
    'w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2 text-sm text-[#172337] dark:text-[#F8FAFC] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  const isRefreshing =
    overviewLoading || ordersLoading || productsLoading || reviewsLoading || adminStatusLoading;

  const activeTabMeta = TAB_ITEMS.find((t) => t.id === activeTab) || TAB_ITEMS[0];

  // Authentication Gate
  if (!adminToken || !adminStatus?.authenticated) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16 lg:py-24">
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-7 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-[#F4F7FC] dark:bg-[#131C2E] text-[#2370F4] dark:text-[#60A5FA]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">
                Store Operations
              </p>
              <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] mt-1">
                Kira Secret Admin Panel
              </h1>
            </div>
          </div>

          {adminStatusLoading && !adminStatus ? (
            <div className="py-8 text-sm text-[#526075] dark:text-[#94A3B8] text-center">
              Checking admin verification state...
            </div>
          ) : (
            <form onSubmit={handlePasscodeSubmit} className="space-y-4">
              <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                {adminStatus?.mode === 'unclaimed'
                  ? 'First-run setup: create a Store Admin Passcode (minimum 6 characters) to protect order updates, catalog pricing, shipping zones, and payment settings.'
                  : 'Enter your Store Admin Passcode to unlock orders, catalog inventory, shipping zones, payment gateways, and review moderation.'}
              </div>

              {authError && (
                <div
                  role="alert"
                  className="bg-[#FEF2F2] dark:bg-[#2B1616] border border-[#FECACA] dark:border-[#4D2424] rounded-lg px-4 py-3 text-xs text-[#991B1B] dark:text-[#FCA5A5]"
                >
                  {authError}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-panel-passcode"
                  className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1.5"
                >
                  {adminStatus?.mode === 'unclaimed'
                    ? 'Set Store Admin Passcode'
                    : 'Store Admin Passcode'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#8A7F74] dark:text-[#8E8479] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-panel-passcode"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="current-password"
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder={
                      adminStatus?.mode === 'unclaimed'
                        ? 'Create passcode (6+ characters)'
                        : 'Enter admin passcode'
                    }
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={unlocking}
                className="w-full py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60"
              >
                {unlocking
                  ? 'Verifying...'
                  : adminStatus?.mode === 'unclaimed'
                    ? 'Claim Passcode & Open Admin'
                    : 'Unlock Admin Panel'}
              </button>

              <p className="text-[11px] text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                For production deployments, set{' '}
                <code className="px-1.5 py-0.5 rounded bg-[#F4F7FC] dark:bg-[#131C2E]">
                  ADMIN_PASSCODE
                </code>{' '}
                in Settings → Secrets so your passcode persists across server restarts.
              </p>
            </form>
          )}

          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] flex justify-between items-center text-xs">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-[#2370F4] dark:text-[#60A5FA] hover:underline"
            >
              ← Return to Storefront
            </button>
            <span className="text-[#526075] dark:text-[#94A3B8]">Session kept in memory</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      {/* Contextual Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E2E8F0] dark:border-[#25344D]">
        <div>
          <p className="text-xs font-medium text-[#2370F4] dark:text-[#60A5FA]">
            Store Admin / {activeTabMeta.label}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#172337] dark:text-[#F8FAFC] mt-1">
            {activeTabMeta.heading}
          </h1>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8] mt-1">
            {activeTabMeta.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {overview && (
            <span className="px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#25344D] bg-[#F4F7FC] dark:bg-[#131C2E] text-xs font-medium text-[#172337] dark:text-[#F8FAFC]">
              {overview.environment.wooStoreConfigured ? 'Live WooCommerce Store' : 'Sandbox Store Mode'}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefreshActive}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Storefront</span>
          </button>
          <button
            type="button"
            onClick={lockAdminSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] rounded-md text-xs font-medium hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Admin</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Bar */}
      <div className="lg:hidden mt-4 flex overflow-x-auto gap-1.5 pb-2 border-b border-[#E2E8F0] dark:border-[#25344D]">
        {TAB_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                  : 'bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#526075] dark:text-[#94A3B8]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Workspace Body: Left Sidebar + Main Content */}
      <div className="mt-6 lg:mt-8 flex flex-col lg:flex-row gap-8">
        <aside className="hidden lg:block lg:w-60 shrink-0">
          <nav aria-label="Admin sections" className="space-y-1 sticky top-24">
            {TAB_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm transition-colors text-left ${
                    active
                      ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] font-medium'
                      : 'text-[#526075] dark:text-[#94A3B8] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'orders' && overview && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] tabular-nums ${
                        active
                          ? 'bg-white/15 dark:bg-black/15 text-[#FFFFFF] dark:text-[#0B111D]'
                          : 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8]'
                      }`}
                    >
                      {overview.metrics.totalOrders}
                    </span>
                  )}
                  {item.id === 'catalog' && overview && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] tabular-nums ${
                        active
                          ? 'bg-white/15 dark:bg-black/15 text-[#FFFFFF] dark:text-[#0B111D]'
                          : 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8]'
                      }`}
                    >
                      {overview.metrics.totalProducts}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex-1 min-w-0">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {overviewLoading && !overview ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 animate-pulse">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-28 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
                  ))}
                </div>
              ) : overview ? (
                <>
                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-1.5">
                      <p className="text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                        Gross Order Volume
                      </p>
                      <p className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                        {formatPrice(overview.metrics.grossOrderVolumeNgn, 'NGN')}
                      </p>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        Across {overview.metrics.totalOrders} tracked orders
                      </p>
                    </div>

                    <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-1.5">
                      <p className="text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                        Order Queue
                      </p>
                      <p className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                        {overview.metrics.pendingOrders} Pending
                      </p>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        {overview.metrics.completedOrders} processing or completed
                      </p>
                    </div>

                    <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-1.5">
                      <p className="text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                        Catalog &amp; Stock
                      </p>
                      <p className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                        {overview.metrics.totalProducts} Products
                      </p>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        {overview.metrics.inStockProducts} in stock · {overview.metrics.outOfStockProducts} out
                      </p>
                    </div>

                    <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-1.5">
                      <p className="text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                        Store Configuration
                      </p>
                      <p className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                        {overview.metrics.shippingZonesCount} Zones
                      </p>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        {overview.metrics.enabledPaymentMethodsCount} payment channels active
                      </p>
                    </div>
                  </div>

                  {/* Connectivity + Cache Strip */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-[#25344D] pb-3">
                        <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                          Store Connectivity
                        </h2>
                        <span className="text-xs text-[#526075] dark:text-[#94A3B8]">
                          Source: {overview.ordersSource === 'woocommerce-rest-api' ? 'WooCommerce REST API' : 'Storefront Ledger'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3.5 rounded-lg bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] space-y-1">
                          <p className="text-[#526075] dark:text-[#94A3B8]">Storefront API</p>
                          <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                            {overview.environment.wooStoreConfigured ? 'Connected' : 'Local Fixture'}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-lg bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] space-y-1">
                          <p className="text-[#526075] dark:text-[#94A3B8]">WooCommerce REST Keys</p>
                          <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                            {overview.environment.wooRestConfigured ? 'Configured' : 'Store API Bridge Only'}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-lg bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] space-y-1">
                          <p className="text-[#526075] dark:text-[#94A3B8]">Nomba Online Gateway</p>
                          <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                            {overview.environment.nombaConfigured ? 'Configured' : 'Env Secrets Needed'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                          Catalog Speed Cache
                        </p>
                        <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC] mt-1 tabular-nums">
                          {overview.cache.size} / {overview.cache.maxEntries} Entries
                        </p>
                        <p className="text-xs text-[#526075] dark:text-[#94A3B8] mt-1">
                          Clear after remote WooCommerce catalog edits.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleFlushCaches}
                        disabled={flushingCache}
                        className="w-full py-2 px-3 border border-[#E2E8F0] dark:border-[#25344D] bg-[#FFFFFF] dark:bg-[#131C2E] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] disabled:opacity-60"
                      >
                        {flushingCache ? 'Flushing Caches...' : 'Flush Server & Browser Cache'}
                      </button>
                    </div>
                  </div>

                  {/* Recent Orders */}
                  <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between gap-3">
                      <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                        Recent Orders
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="text-xs font-medium text-[#2370F4] dark:text-[#60A5FA] hover:underline"
                      >
                        Open Full Order Ledger →
                      </button>
                    </div>

                    {overview.recentOrders.length === 0 ? (
                      <div className="p-8 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                        No orders recorded in the current storefront session yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] bg-[#FFFFFF] dark:bg-[#131C2E]">
                              <th className="py-3 px-4 font-medium">Order</th>
                              <th className="py-3 px-4 font-medium">Customer</th>
                              <th className="py-3 px-4 font-medium">Channel</th>
                              <th className="py-3 px-4 font-medium">Status</th>
                              <th className="py-3 px-4 font-medium text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                            {overview.recentOrders.map((ord) => (
                              <tr
                                key={ord.id}
                                onClick={() => {
                                  setActiveTab('orders');
                                  openOrderInspector(ord);
                                }}
                                className="hover:bg-[#FFFFFF] dark:hover:bg-[#131C2E] cursor-pointer transition-colors"
                              >
                                <td className="py-3 px-4 font-medium text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                                  #{ord.number}
                                </td>
                                <td className="py-3 px-4 text-[#526075] dark:text-[#94A3B8]">
                                  {ord.billing.first_name} {ord.billing.last_name}
                                </td>
                                <td className="py-3 px-4 text-xs text-[#526075] dark:text-[#94A3B8]">
                                  {ord.payment_method_title}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium border ${statusBadgeClasses(
                                      ord.status
                                    )}`}
                                  >
                                    {formatOrderStatus(ord.status)}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right font-medium text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                                  {formatPrice(ord.total, ord.currency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {ORDER_STATUS_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setOrderStatusFilter(f.value)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        orderStatusFilter === f.value
                          ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                          : 'bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#526075] dark:text-[#94A3B8] hover:border-[#2370F4] dark:hover:border-[#60A5FA]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-[#8A7F74] dark:text-[#8E8479] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, email, or MTCN..."
                    className={`${inputClass} pl-9`}
                  />
                </div>
              </div>

              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
                  <span className="tabular-nums">{orders.length} orders displayed</span>
                  <span>
                    Source:{' '}
                    {ordersSource === 'woocommerce-rest-api'
                      ? 'WooCommerce REST API'
                      : 'Storefront Order Ledger'}
                  </span>
                </div>

                {ordersLoading ? (
                  <div className="p-8 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                    Loading orders...
                  </div>
                ) : orders.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                    No orders match the current filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] bg-[#FFFFFF] dark:bg-[#131C2E]">
                          <th className="py-3 px-4 font-medium">Order #</th>
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Date</th>
                          <th className="py-3 px-4 font-medium">Payment</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Total</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                        {orders.map((ord) => (
                          <tr
                            key={ord.id}
                            className="hover:bg-[#FFFFFF] dark:hover:bg-[#131C2E] transition-colors"
                          >
                            <td className="py-3.5 px-4 font-medium text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                              #{ord.number}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="text-[#172337] dark:text-[#F8FAFC] font-medium">
                                {ord.billing.first_name} {ord.billing.last_name}
                              </p>
                              <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                                {ord.billing.email || ord.billing.city}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                              {formatDateShort(ord.date_created)}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="text-xs text-[#172337] dark:text-[#F8FAFC]">
                                {ord.payment_method_title}
                              </p>
                              {ord.transaction_id && (
                                <p className="text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
                                  Ref: {ord.transaction_id}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium border ${statusBadgeClasses(
                                  ord.status
                                )}`}
                              >
                                {formatOrderStatus(ord.status)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-medium text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                              {formatPrice(ord.total, ord.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openOrderInspector(ord)}
                                className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA]"
                              >
                                Inspect
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CATALOG & INVENTORY TAB */}
          {activeTab === 'catalog' && (
            <div className="space-y-5">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg">
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('categories')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    catalogSubTab === 'categories'
                      ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  Category Visibility (ON / OFF)
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('products')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    catalogSubTab === 'products'
                      ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  Products &amp; Stock
                </button>
              </div>

              {catalogSubTab === 'categories' ? (
                <AdminCategoriesPanel adminToken={adminToken} onStatusMessage={showToast} />
              ) : (
                <>
                  <div className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg px-4 py-3 text-xs text-[#526075] dark:text-[#94A3B8]">
                    {wooRestConfigured
                      ? 'WooCommerce REST API keys are active: price, stock, and featured edits sync directly to WooCommerce and clear server cache.'
                      : 'WooCommerce Store API bridge mode: edits take effect immediately as storefront runtime overrides and refresh the client cache.'}
                  </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#8A7F74] dark:text-[#8E8479] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter products by name or SKU..."
                    className={`${inputClass} pl-9`}
                  />
                </div>
                <select
                  aria-label="Filter catalog by category"
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
                {productsLoading ? (
                  <div className="p-8 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                    Loading product catalog...
                  </div>
                ) : products.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                    No products matched your search.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] bg-[#FFFFFF] dark:bg-[#131C2E]">
                          <th className="py-3 px-4 font-medium">Product</th>
                          <th className="py-3 px-4 font-medium">Category</th>
                          <th className="py-3 px-4 font-medium">Stock</th>
                          <th className="py-3 px-4 font-medium">Base Price (NGN)</th>
                          <th className="py-3 px-4 font-medium">Featured</th>
                          <th className="py-3 px-4 font-medium text-right">Edit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                        {products.map((prod) => (
                          <tr
                            key={prod.id}
                            className="hover:bg-[#FFFFFF] dark:hover:bg-[#131C2E] transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <img
                                  src={prod.images[0]?.src || '/pwa-192x192.png'}
                                  alt={prod.name}
                                  className="w-10 h-10 rounded object-cover bg-[#F4F7FC] dark:bg-[#131C2E] shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-medium text-[#172337] dark:text-[#F8FAFC] truncate max-w-xs">
                                    {prod.name}
                                  </p>
                                  <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                                    {prod.sku || `ID #${prod.id}`}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#526075] dark:text-[#94A3B8]">
                              {prod.categories[0]?.name || 'Uncategorized'}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium border ${statusBadgeClasses(
                                    prod.stock_status
                                  )}`}
                                >
                                  {prod.stock_status === 'instock'
                                    ? 'In Stock'
                                    : prod.stock_status === 'outofstock'
                                      ? 'Out of Stock'
                                      : 'Backorder'}
                                </span>
                                {prod.stock_quantity !== null && prod.stock_quantity !== undefined && (
                                  <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                                    ({prod.stock_quantity})
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 tabular-nums">
                              <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                                {formatPrice(prod.price, 'NGN')}
                              </span>
                              {prod.on_sale && prod.regular_price && (
                                <span className="ml-2 text-xs line-through text-[#8A7F74]">
                                  {formatPrice(prod.regular_price, 'NGN')}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#526075] dark:text-[#94A3B8]">
                              {prod.featured ? 'Featured' : 'Standard'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openProductEditor(prod)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA]"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
                </>
              )}
            </div>
          )}

          {/* SHIPPING TAB */}
          {activeTab === 'shipping' && (
            <AdminShippingTab adminToken={adminToken} onAuthExpired={handleAuthExpired} />
          )}

          {/* PAYMENTS TAB */}
          {activeTab === 'payments' && (
            <AdminPaymentsTab adminToken={adminToken} onAuthExpired={handleAuthExpired} />
          )}

          {/* REVIEWS MODERATION TAB */}
          {activeTab === 'reviews' && (
            <div className="space-y-5">
              <AdminReviewOutreachPanel adminToken={adminToken} onAuthExpired={handleAuthExpired} />
              <div className="flex flex-wrap gap-1.5">
                {REVIEW_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setReviewFilter(f.value)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      reviewFilter === f.value
                        ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                        : 'bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#526075] dark:text-[#94A3B8] hover:border-[#2370F4] dark:hover:border-[#60A5FA]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {reviewsLoading ? (
                <div className="p-8 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                  Loading customer reviews...
                </div>
              ) : reviews.length === 0 ? (
                <div className="p-10 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl text-center text-sm text-[#526075] dark:text-[#94A3B8]">
                  No customer reviews found in this moderation view.
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
                    >
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-medium text-sm text-[#172337] dark:text-[#F8FAFC]">
                            {rev.reviewer}
                          </span>
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium border ${statusBadgeClasses(
                              rev.status
                            )}`}
                          >
                            {rev.status.toUpperCase()}
                          </span>
                          {rev.verified && (
                            <span className="text-[11px] text-[#2370F4] dark:text-[#60A5FA] font-medium">
                              Verified Buyer
                            </span>
                          )}
                          <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                            {formatDateShort(rev.date_created)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5 text-[#2370F4] dark:text-[#60A5FA]">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3.5 h-3.5 ${
                                  n <= rev.rating ? 'fill-current' : 'opacity-30'
                                }`}
                              />
                            ))}
                          </div>
                          {rev.product_name && (
                            <span className="text-xs text-[#526075] dark:text-[#94A3B8]">
                              on {rev.product_name}
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-[#172337] dark:text-[#F8FAFC] leading-relaxed">
                          {rev.review}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={moderatingId === rev.id || rev.status === 'approved'}
                          onClick={() => handleModerateReview(rev.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] disabled:opacity-45"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={moderatingId === rev.id || rev.status === 'hold'}
                          onClick={() => handleModerateReview(rev.id, 'hold')}
                          className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC] disabled:opacity-45"
                        >
                          Hold
                        </button>
                        <button
                          type="button"
                          disabled={moderatingId === rev.id || rev.status === 'trash'}
                          onClick={() => handleModerateReview(rev.id, 'trash')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] hover:border-[#991B1B] disabled:opacity-45"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ANALYTICS & SEO TAB */}
          {activeTab === 'analytics' && (
            <AdminAnalyticsTab adminToken={adminToken} onAuthExpired={handleAuthExpired} />
          )}

          {/* SYSTEM & INTEGRATIONS TAB */}
          {activeTab === 'system' && (
            <div className="space-y-6">
              {/* Live Integration Diagnostics */}
              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#25344D] pb-3">
                  <div>
                    <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                      WooCommerce &amp; Nomba Diagnostics
                    </h2>
                    <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                      Server-side credential and endpoint checks (secret keys remain strictly on the server).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadDiagnostics()}
                    disabled={diagnosticsLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-[#FFFFFF] dark:bg-[#131C2E] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${diagnosticsLoading ? 'animate-spin' : ''}`} />
                    <span>{diagnosticsLoading ? 'Checking...' : 'Re-check Diagnostics'}</span>
                  </button>
                </div>

                {diagnostics ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#172337] dark:text-[#F8FAFC]">
                          WooCommerce Store
                        </span>
                        {diagnostics.woocommerce.reachable ? (
                          <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
                        )}
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>Operating Mode</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.mode === 'live' ? 'Live WooCommerce' : 'Sandbox Fixture'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>WOOCOMMERCE_STORE_URL</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.woocommerce.storeUrlConfigured ? 'Configured' : 'Missing'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>REST API Keys</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.woocommerce.restApiConfigured ? 'Configured' : 'Bridge Only'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>WordPress Auth</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.wordpressAuth.method}
                        </span>
                      </div>
                      {diagnostics.woocommerce.error && (
                        <p className="pt-1 text-[#991B1B] dark:text-[#FCA5A5]">
                          {typeof diagnostics.woocommerce.error === 'string'
                            ? diagnostics.woocommerce.error
                            : (diagnostics.woocommerce.error as { message?: string })?.message ||
                              JSON.stringify(diagnostics.woocommerce.error)}
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#172337] dark:text-[#F8FAFC]">
                          Nomba &amp; Webhooks
                        </span>
                        {diagnostics.nomba.configured ? (
                          <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
                        )}
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>Nomba Bridge Mode</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.nomba.bridgeMode}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>Nomba Gateway Secrets</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.nomba.configured ? 'Configured' : 'Pending'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                        <span>Webhook Signing Secret</span>
                        <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {diagnostics.webhooks.secretConfigured ? 'Configured' : 'Not Set'}
                        </span>
                      </div>
                      {diagnostics.nomba.missingVariables.length > 0 && (
                        <p className="pt-1 font-mono text-[11px] text-[#2370F4] dark:text-[#60A5FA]">
                          Missing: {diagnostics.nomba.missingVariables.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                    Loading server diagnostics...
                  </p>
                )}
              </div>

              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                    Server &amp; Browser Memory Cache
                  </h2>
                  <p className="text-sm text-[#526075] dark:text-[#94A3B8] tabular-nums">
                    {overview
                      ? `${overview.cache.size} of ${overview.cache.maxEntries} server entries active`
                      : 'Inspecting cache occupancy'}
                    {' · '}Browser cache keys synced under <code className="text-xs">kira_cache_v1</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleFlushCaches}
                  disabled={flushingCache}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${flushingCache ? 'animate-spin' : ''}`} />
                  <span>{flushingCache ? 'Flushing...' : 'Flush All Caches'}</span>
                </button>
              </div>

              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
                <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                  Signed Webhook Endpoints
                </h2>
                <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                  Register these URLs in WooCommerce and your Nomba merchant dashboard for automatic
                  order settlement and catalog cache invalidation.
                </p>

                <div className="space-y-3">
                  {[
                    {
                      label: 'WooCommerce Webhook',
                      url:
                        overview?.environment.webhookUrls.woocommerce ||
                        `${window.location.origin}/api/webhooks/woocommerce`,
                    },
                    {
                      label: 'Nomba Webhook',
                      url:
                        overview?.environment.webhookUrls.nomba ||
                        `${window.location.origin}/api/webhooks/nomba`,
                    },
                  ].map((wh) => (
                    <div
                      key={wh.label}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {wh.label}
                        </p>
                        <p className="text-xs text-[#526075] dark:text-[#94A3B8] truncate font-mono">
                          {wh.url}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(wh.label, wh.url)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] shrink-0"
                      >
                        {copiedWebhook === wh.label ? (
                          <Check className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedWebhook === wh.label ? 'Copied' : 'Copy URL'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3 text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                <h3 className="font-display text-lg text-[#172337] dark:text-[#F8FAFC]">
                  Deployment Secrets Checklist
                </h3>
                <p>
                  Configure <code className="text-[#172337] dark:text-[#F8FAFC]">ADMIN_PASSCODE</code>,{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">WOOCOMMERCE_CONSUMER_KEY</code>,{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">WOOCOMMERCE_CONSUMER_SECRET</code>,{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">NOMBA_CLIENT_ID</code>,{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">NOMBA_SECRET_KEY</code>,{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">NOMBA_ACCOUNT_ID</code>, and{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">WOOCOMMERCE_WEBHOOK_SECRET</code>{' '}
                  in Settings → Secrets. Never prefix private API secrets with{' '}
                  <code className="text-[#172337] dark:text-[#F8FAFC]">VITE_</code>.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Shipping & Zones Editor',
                    desc: 'Adjust delivery thresholds, courier rates, and WooCommerce zone imports.',
                    tab: 'shipping' as AdminTab,
                  },
                  {
                    title: 'Payment Channels Editor',
                    desc: 'Manage Nomba gateway, Direct Bank Transfer accounts, and Western Union.',
                    tab: 'payments' as AdminTab,
                  },
                  {
                    title: 'Catalog & Stock Manager',
                    desc: 'Update product pricing, stock quantities, and featured showcase visibility.',
                    tab: 'catalog' as AdminTab,
                  },
                ].map((card) => (
                  <button
                    key={card.tab}
                    type="button"
                    onClick={() => setActiveTab(card.tab)}
                    className="text-left bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-1.5 hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors"
                  >
                    <p className="font-medium text-sm text-[#172337] dark:text-[#F8FAFC]">
                      {card.title} →
                    </p>
                    <p className="text-xs text-[#526075] dark:text-[#94A3B8]">{card.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ORDER INSPECTOR MODAL */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-inspector-title"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-4">
              <div>
                <p className="text-xs text-[#2370F4] dark:text-[#60A5FA]">Order Inspector</p>
                <h2
                  id="order-inspector-title"
                  className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums"
                >
                  Order #{selectedOrder.number}
                </h2>
                <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                  Placed {formatDateShort(selectedOrder.date_created)} · {selectedOrder.payment_method_title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close order inspector"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1">
                <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">Billing Contact</p>
                <p className="text-[#526075] dark:text-[#94A3B8]">
                  {selectedOrder.billing.first_name} {selectedOrder.billing.last_name}
                </p>
                <p className="text-[#526075] dark:text-[#94A3B8]">{selectedOrder.billing.email}</p>
                <p className="text-[#526075] dark:text-[#94A3B8]">{selectedOrder.billing.phone}</p>
              </div>
              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1">
                <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">Delivery Destination</p>
                <p className="text-[#526075] dark:text-[#94A3B8]">{selectedOrder.shipping.address_1}</p>
                <p className="text-[#526075] dark:text-[#94A3B8]">
                  {selectedOrder.shipping.city}, {selectedOrder.shipping.state},{' '}
                  {selectedOrder.shipping.country}
                </p>
              </div>
            </div>

            {selectedOrder.customer_note && (
              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5 text-xs">
                <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">Customer Note: </span>
                <span className="text-[#526075] dark:text-[#94A3B8]">{selectedOrder.customer_note}</span>
              </div>
            )}

            <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-xs">
              {selectedOrder.line_items.map((item) => (
                <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">{item.name}</p>
                    <p className="text-[#526075] dark:text-[#94A3B8] tabular-nums">
                      Qty {item.quantity} {item.sku ? `· ${item.sku}` : ''}
                    </p>
                  </div>
                  <span className="font-medium text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                    {formatPrice(item.total, selectedOrder.currency)}
                  </span>
                </div>
              ))}
              <div className="px-4 py-3 flex items-center justify-between bg-[#FFFFFF] dark:bg-[#131C2E] font-semibold text-sm text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                <span>Order Total (incl. shipping {formatPrice(selectedOrder.shipping_total, selectedOrder.currency)})</span>
                <span>{formatPrice(selectedOrder.total, selectedOrder.currency)}</span>
              </div>
            </div>

            <form onSubmit={handleSaveOrder} className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="adm-ord-status"
                    className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                  >
                    Order Status
                  </label>
                  <select
                    id="adm-ord-status"
                    value={orderStatusDraft}
                    onChange={(e) => setOrderStatusDraft(e.target.value)}
                    className={inputClass}
                  >
                    {ORDER_STATUS_FILTERS.filter((f) => f.value !== 'all').map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="adm-ord-tx"
                    className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                  >
                    Payment Reference / MTCN
                  </label>
                  <input
                    id="adm-ord-tx"
                    type="text"
                    value={orderTxDraft}
                    onChange={(e) => setOrderTxDraft(e.target.value)}
                    placeholder="Nomba ref, bank receipt, or MTCN"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] rounded-md text-xs font-medium hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60"
                >
                  {savingOrder ? 'Saving...' : 'Update Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRODUCT EDITOR MODAL */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-editor-title"
          onClick={() => setEditingProduct(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-4">
              <div>
                <p className="text-xs text-[#2370F4] dark:text-[#60A5FA]">Catalog &amp; Inventory Editor</p>
                <h2
                  id="product-editor-title"
                  className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]"
                >
                  {editingProduct.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close product editor"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label
                  htmlFor="adm-prod-name"
                  className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                >
                  Product Title
                </label>
                <input
                  id="adm-prod-name"
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="adm-prod-reg"
                    className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                  >
                    Regular Price (NGN)
                  </label>
                  <input
                    id="adm-prod-reg"
                    type="number"
                    min={0}
                    step={50}
                    required
                    value={productForm.regular_price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, regular_price: e.target.value })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="adm-prod-sale"
                    className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                  >
                    Sale Price (NGN, optional)
                  </label>
                  <input
                    id="adm-prod-sale"
                    type="number"
                    min={0}
                    step={50}
                    value={productForm.sale_price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, sale_price: e.target.value })
                    }
                    placeholder="Leave blank if not on sale"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="adm-prod-stock"
                    className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                  >
                    Stock Status
                  </label>
                  <select
                    id="adm-prod-stock"
                    value={productForm.stock_status}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        stock_status: e.target.value as 'instock' | 'outofstock' | 'onbackorder',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="instock">In Stock</option>
                    <option value="outofstock">Out of Stock</option>
                    <option value="onbackorder">On Backorder</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="adm-prod-qty"
                    className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                  >
                    Stock Quantity (blank = unmanaged)
                  </label>
                  <input
                    id="adm-prod-qty"
                    type="number"
                    min={0}
                    value={productForm.stock_quantity}
                    onChange={(e) =>
                      setProductForm({ ...productForm, stock_quantity: e.target.value })
                    }
                    placeholder="Unmanaged"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="adm-prod-short"
                  className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
                >
                  Short Summary
                </label>
                <textarea
                  id="adm-prod-short"
                  rows={3}
                  value={productForm.short_description}
                  onChange={(e) =>
                    setProductForm({ ...productForm, short_description: e.target.value })
                  }
                  className={inputClass}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172337] dark:text-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={productForm.featured}
                  onChange={(e) =>
                    setProductForm({ ...productForm, featured: e.target.checked })
                  }
                  className="accent-[#2370F4]"
                />
                <span>Feature in Storefront Curated Showcase</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] rounded-md text-xs font-medium hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60"
                >
                  {savingProduct ? 'Saving Product...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
