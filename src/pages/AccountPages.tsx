import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Heart,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { OrderShippingSummary } from '../components/shipping';
import { useStore } from '../context/StoreContext';
import { apiRequest, downloadProtectedFile, setInMemorySessionToken } from '../lib/apiClient';
import { formatDateShort, formatMoney, formatOrderStatus } from '../lib/format';
import { applyPageSeo } from '../lib/seo';
import type {
  CustomerAddress,
  CustomerDownload,
  CustomerProfile,
  OrderRecord,
  PaginatedOrdersResult,
  PaymentTokenCapabilities,
  SavedPaymentMethod,
} from '../types/commerce';

const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT (Abuja)',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
];

const COUNTRY_OPTIONS = [
  { code: 'NG', label: 'Nigeria (NG)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'GH', label: 'Ghana (GH)' },
  { code: 'CM', label: 'Cameroon (CM)' },
];

type AccountNavSection =
  | 'dashboard'
  | 'orders'
  | 'downloads'
  | 'addresses'
  | 'payment-methods'
  | 'edit-account';

function isOrderPaid(order: OrderRecord): boolean {
  return order.status === 'processing' || order.status === 'completed';
}

function getOrderItemCount(order: OrderRecord): number {
  return order.line_items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
}

function AccountSignInPrompt({ title }: { title?: string }) {
  const { navigate } = useStore();
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
      <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
        {title || 'Sign in to Your Account'}
      </h1>
      <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
        Access your saved shipping details, downloadable guides, saved payment methods, and WooCommerce order history.
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => navigate('/register')}
          className="px-6 py-3 border border-[#E2E8F0] dark:border-[#25344D] text-sm font-medium text-[#172337] dark:text-[#F8FAFC] rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#172337] transition-colors whitespace-nowrap"
        >
          Create Account
        </button>
      </div>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigate('/my-account/lost-password')}
          className="text-xs underline text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
        >
          Forgot your password?
        </button>
      </div>
    </div>
  );
}

function AccountLayout({
  activeSection,
  heading,
  subtitle,
  children,
}: {
  activeSection: AccountNavSection;
  heading?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { customer, authLoading, wishlistIds, logoutCustomer, navigate } = useStore();

  if (authLoading) {
    return (
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6 animate-pulse">
        <div className="h-10 w-64 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-4 lg:col-span-3 space-y-2">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-11 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-md" />
            ))}
          </div>
          <div className="md:col-span-8 lg:col-span-9 h-72 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!customer) {
    return <AccountSignInPrompt />;
  }

  const navItems: Array<{
    key: AccountNavSection | 'wishlist' | 'track';
    label: string;
    path: string;
    icon: React.ReactNode;
    badge?: string | number;
  }> = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      path: '/my-account',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'orders',
      label: 'Orders',
      path: '/my-account/orders',
      icon: <Package className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'downloads',
      label: 'Downloads',
      path: '/my-account/downloads',
      icon: <Download className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'addresses',
      label: 'Addresses',
      path: '/my-account/edit-address',
      icon: <MapPin className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'payment-methods',
      label: 'Payment Methods',
      path: '/my-account/payment-methods',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'edit-account',
      label: 'Account Details',
      path: '/my-account/edit-account',
      icon: <User className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'wishlist',
      label: 'Wishlist',
      path: '/wishlist',
      icon: <Heart className="w-4 h-4 shrink-0" />,
      badge: wishlistIds.length,
    },
    {
      key: 'track',
      label: 'Track Order',
      path: '/track-order',
      icon: <Search className="w-4 h-4 shrink-0" />,
    },
  ];

  const displayName =
    customer.display_name?.trim() ||
    `${customer.first_name || ''} ${customer.last_name || ''}`.trim() ||
    customer.username;

  return (
    <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">
            My Account
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl text-[#172337] dark:text-[#F8FAFC]">
            {heading || displayName}
          </h1>
          <p className="mt-1 text-sm text-[#526075] dark:text-[#94A3B8]">
            {subtitle || `${displayName} · ${customer.email}`}
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            await logoutCustomer();
            navigate('/');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#172337] transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Mobile horizontal tab bar */}
      <nav
        aria-label="Account navigation mobile"
        className="md:hidden mt-6 flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E2E8F0] dark:border-[#25344D]"
      >
        {navItems.map((item) => {
          const isActive = item.key === activeSection;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.path)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                isActive
                  ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                  : 'bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="tabular-nums opacity-80">({item.badge})</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Desktop left sidebar */}
        <nav aria-label="Account navigation" className="hidden md:block md:col-span-4 lg:col-span-3 space-y-2">
          {navItems.map((item) => {
            const isActive = item.key === activeSection;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                    : 'bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#2A241E]'
                }`}
              >
                <span className="flex items-center gap-3">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="text-xs tabular-nums opacity-75">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="md:col-span-8 lg:col-span-9 space-y-6">{children}</div>
      </div>
    </div>
  );
}

export function MyAccountPage() {
  const { customer, wishlistIds, navigate } = useStore();
  const [recentOrders, setRecentOrders] = useState<OrderRecord[]>([]);
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'My Account – Kira Secret Skincare',
      description: 'Manage your Kira Secret Skincare orders, addresses, downloads, and account settings.',
      canonicalPath: '/my-account',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (!customer) {
      setOrdersLoading(false);
      return;
    }
    let cancelled = false;
    setOrdersLoading(true);
    setOrdersError(null);
    apiRequest<PaginatedOrdersResult>('/api/account/orders?page=1&perPage=3')
      .then((res) => {
        if (!cancelled) {
          setRecentOrders(res.orders || []);
          setTotalOrders(res.total || (res.orders ? res.orders.length : 0));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setOrdersError(err instanceof Error ? err.message : 'Unable to load recent orders');
        }
      })
      .finally(() => {
        if (!cancelled) setOrdersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customer]);

  const billingSummary = customer?.billing?.address_1
    ? `${customer.billing.address_1}, ${customer.billing.city}${customer.billing.state ? `, ${customer.billing.state}` : ''}`
    : 'Not yet configured';

  const shippingSummary = customer?.shipping?.address_1
    ? `${customer.shipping.address_1}, ${customer.shipping.city}${customer.shipping.state ? `, ${customer.shipping.state}` : ''}`
    : 'Same as billing or not yet set';

  return (
    <AccountLayout activeSection="dashboard" heading="Account Dashboard">
      {/* Welcome & quick overview cards */}
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            Welcome back{customer?.first_name ? `, ${customer.first_name}` : ''}
          </h2>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            From your account dashboard you can view recent WooCommerce orders, complete unpaid orders, download digital skincare guides, manage your shipping and billing addresses, and edit your profile and password.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1">
            <p className="text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
              Orders Placed
            </p>
            <p className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {ordersLoading ? '...' : totalOrders}
            </p>
            <button
              type="button"
              onClick={() => navigate('/my-account/orders')}
              className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
            >
              View all orders
            </button>
          </div>

          <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1">
            <p className="text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
              Saved Wishlist
            </p>
            <p className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {wishlistIds.length}
            </p>
            <button
              type="button"
              onClick={() => navigate('/wishlist')}
              className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
            >
              Open wishlist
            </button>
          </div>

          <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1">
            <p className="text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
              Delivery Profile
            </p>
            <p className="text-xs font-medium text-[#172337] dark:text-[#F8FAFC] line-clamp-2 pt-1">
              {shippingSummary}
            </p>
            <button
              type="button"
              onClick={() => navigate('/my-account/edit-address')}
              className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
            >
              Manage addresses
            </button>
          </div>
        </div>
      </div>

      {/* Recent orders summary */}
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between gap-4">
          <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Recent Orders</h2>
          <button
            type="button"
            onClick={() => navigate('/my-account/orders')}
            className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC] whitespace-nowrap"
          >
            Full Order History
          </button>
        </div>

        {ordersLoading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-md" />
            ))}
          </div>
        ) : ordersError ? (
          <div className="p-6 text-sm text-[#991B1B] dark:text-[#FCA5A5]">{ordersError}</div>
        ) : recentOrders.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
              You have not placed an order yet.
            </p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              Browse Products
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs uppercase text-[#526075] dark:text-[#94A3B8]">
                <tr>
                  <th className="py-3 px-5">Order</th>
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5">Total</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                {recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="py-3.5 px-5 font-medium tabular-nums">#{order.number}</td>
                    <td className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">
                      {formatDateShort(order.date_created)}
                    </td>
                    <td className="py-3.5 px-5">{formatOrderStatus(order.status)}</td>
                    <td className="py-3.5 px-5 font-medium tabular-nums">
                      {formatMoney(order.total, order.currency_symbol, order.currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right space-x-2 whitespace-nowrap">
                      {(order.needs_payment || order.status === 'on-hold') && (
                        <button
                          type="button"
                          onClick={() => navigate(`/checkout/order-pay/${order.id}`)}
                          className="px-3 py-1.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0]"
                        >
                          {order.status === 'on-hold' ? 'Pay / Details' : 'Pay'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`/my-account/view-order/${order.id}`)}
                        className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick actions grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
              Billing &amp; Shipping Addresses
            </h3>
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">{billingSummary}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/my-account/edit-address')}
            className="px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] whitespace-nowrap"
          >
            Edit Addresses
          </button>
        </div>

        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
              Account Details &amp; Password
            </h3>
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
              Update your name, display name, email, or password.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/my-account/edit-account')}
            className="px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] whitespace-nowrap"
          >
            Edit Details
          </button>
        </div>

        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">Downloads</h3>
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
              Access skincare regimen guides &amp; customer downloads.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/my-account/downloads')}
            className="px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] whitespace-nowrap"
          >
            View Downloads
          </button>
        </div>

        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
              Payment Methods
            </h3>
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
              Manage saved gateway payment tokens &amp; default method.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/my-account/payment-methods')}
            className="px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] whitespace-nowrap"
          >
            Manage Methods
          </button>
        </div>
      </div>
    </AccountLayout>
  );
}

export function OrderHistoryPage() {
  const { customer, authLoading, navigate } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  useEffect(() => {
    applyPageSeo({
      title: 'Orders – My Account – Kira Secret Skincare',
      description: 'View your past and current Kira Secret Skincare orders.',
      canonicalPath: '/my-account/orders',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!customer) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('perPage', '10');
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (appliedSearch.trim()) params.set('search', appliedSearch.trim());

    apiRequest<PaginatedOrdersResult>(`/api/account/orders?${params.toString()}`)
      .then((res) => {
        if (!cancelled) {
          setOrders(res.orders || []);
          setTotalPages(Math.max(1, res.totalPages || 1));
          setTotalOrders(res.total ?? (res.orders?.length || 0));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load orders');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [customer, authLoading, page, statusFilter, appliedSearch]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  return (
    <AccountLayout
      activeSection="orders"
      heading="Order History"
      subtitle={`${totalOrders} total order${totalOrders === 1 ? '' : 's'} linked to your account`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg">
          {[
            { id: 'all', label: 'All' },
            { id: 'pending', label: 'Pending' },
            { id: 'on-hold', label: 'On Hold' },
            { id: 'processing', label: 'Processing' },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <label htmlFor="order-history-search" className="sr-only">
            Search orders by number or product
          </label>
          <input
            id="order-history-search"
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (e.target.value === '') {
                setPage(1);
                setAppliedSearch('');
              }
            }}
            placeholder="Order # or product..."
            className="w-full sm:w-56 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
          />
          <button
            type="submit"
            className="px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] whitespace-nowrap"
          >
            Search
          </button>
        </form>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-12 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-md" />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-sm p-4 rounded-md"
        >
          {error}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-[#F4F7FC]/60 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            {statusFilter === 'all' && !appliedSearch ? 'No orders found' : 'No matching orders'}
          </p>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
            {statusFilter === 'all' && !appliedSearch
              ? 'Orders placed with your account will appear here.'
              : 'Try clearing your status filter or search query to view all orders.'}
          </p>
          {statusFilter === 'all' && !appliedSearch ? (
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-2 px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              Shop Now
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setSearchInput('');
                setAppliedSearch('');
                setPage(1);
              }}
              className="mt-2 px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md text-[#172337] dark:text-[#F8FAFC]"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs uppercase text-[#526075] dark:text-[#94A3B8]">
                <tr>
                  <th className="py-3.5 px-5">Order</th>
                  <th className="py-3.5 px-5">Date</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5">Items</th>
                  <th className="py-3.5 px-5">Total</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-[#172337] dark:text-[#F8FAFC]">
                {orders.map((order) => {
                  const itemCount = getOrderItemCount(order);
                  return (
                    <tr key={order.id}>
                      <td className="py-4 px-5 font-medium tabular-nums">#{order.number}</td>
                      <td className="py-4 px-5 text-[#526075] dark:text-[#94A3B8] whitespace-nowrap">
                        {formatDateShort(order.date_created)}
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap">
                        <span className="inline-block px-2.5 py-1 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium">
                          {formatOrderStatus(order.status)}
                        </span>
                      </td>
                      <td className="py-4 px-5 tabular-nums text-[#526075] dark:text-[#94A3B8] whitespace-nowrap">
                        {itemCount} item{itemCount === 1 ? '' : 's'}
                      </td>
                      <td className="py-4 px-5 font-medium tabular-nums whitespace-nowrap">
                        {formatMoney(order.total, order.currency_symbol, order.currency)}
                      </td>
                      <td className="py-4 px-5 text-right space-x-2 whitespace-nowrap">
                        {(order.needs_payment || order.status === 'on-hold') && (
                          <button
                            type="button"
                            onClick={() => navigate(`/checkout/order-pay/${order.id}`)}
                            className="px-3 py-1.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0]"
                          >
                            {order.status === 'on-hold' ? 'Pay / Details' : 'Pay'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/my-account/view-order/${order.id}`)}
                          className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-4 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] disabled:opacity-40 hover:bg-[#F4F7FC] dark:hover:bg-[#172337]"
              >
                Previous
              </button>
              <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] disabled:opacity-40 hover:bg-[#F4F7FC] dark:hover:bg-[#172337]"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </AccountLayout>
  );
}

export function OrderDetailPage({ orderId }: { orderId: number }) {
  const { customer, authLoading, navigate, addToCart, showToast } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [reordering, setReordering] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: `Order #${orderId} – My Account – Kira Secret Skincare`,
      description: 'Order details, billing & shipping summary, and customer order notes.',
      canonicalPath: `/my-account/view-order/${orderId}`,
      noIndex: true,
    });
  }, [orderId]);

  useEffect(() => {
    if (authLoading) return;
    if (!customer) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiRequest<{ order: OrderRecord }>(`/api/account/orders/${orderId}`)
      .then((res) => {
        if (!cancelled) setOrder(res.order);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load order');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, customer, authLoading]);

  const handleReorder = async () => {
    if (!order || !order.line_items.length) return;
    setReordering(true);
    let addedCount = 0;
    try {
      for (const item of order.line_items) {
        if (item.product_id > 0) {
          await addToCart(
            item.product_id,
            item.quantity,
            item.variation_id > 0 ? item.variation_id : undefined
          );
          addedCount += 1;
        }
      }
      if (addedCount > 0) {
        showToast(`Added ${addedCount} item${addedCount === 1 ? '' : 's'} to your bag`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Some items could not be reordered');
    } finally {
      setReordering(false);
    }
  };

  const handleDownload = async (downloadId: string, name: string) => {
    if (!order) return;
    setDownloadingId(downloadId);
    try {
      await downloadProtectedFile(
        `/api/account/downloads/${encodeURIComponent(downloadId)}?orderId=${order.id}`,
        name
      );
      showToast(`Downloading ${name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download file');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <AccountLayout
      activeSection="orders"
      heading={order ? `Order #${order.number}` : `Order #${orderId}`}
      subtitle={
        order
          ? `Placed ${formatDateShort(order.date_created)} · ${formatOrderStatus(order.status)}`
          : 'Order details and fulfillment summary'
      }
    >
      {loading ? (
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4 animate-pulse">
          <div className="h-6 w-48 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
          <div className="h-32 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
        </div>
      ) : error || !order ? (
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 text-center space-y-4">
          <AlertCircle className="w-7 h-7 text-[#2370F4] dark:text-[#60A5FA] mx-auto" />
          <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            Order Details Unavailable
          </h2>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
            {error || 'Only the customer who placed this order can view its details.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/my-account/orders')}
            className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
          >
            Back to Order History
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('/my-account/orders')}
              className="inline-flex items-center gap-1.5 text-xs text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Order History</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {(order.needs_payment || order.status === 'on-hold') && (
                <button
                  type="button"
                  onClick={() => navigate(`/checkout/order-pay/${order.id}`)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2370F4] dark:bg-[#60A5FA] text-white dark:text-[#0B111D] text-xs font-medium rounded-md hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{order.status === 'on-hold' ? 'Complete Payment / Bank Info' : 'Pay for Order'}</span>
                </button>
              )}

              {order.line_items.length > 0 && (
                <button
                  type="button"
                  disabled={reordering}
                  onClick={handleReorder}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{reordering ? 'Adding to Bag...' : 'Reorder Items'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Order Meta Header */}
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                Placed {formatDateShort(order.date_created)}
              </p>
              <p className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC]">
                Payment Method: {order.payment_method_title || order.payment_method || 'Not specified'}
              </p>
              {order.transaction_id && (
                <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                  Reference: {order.transaction_id}
                </p>
              )}
            </div>
            <div className="text-right space-y-1">
              <span className="inline-block px-3 py-1 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC]">
                {formatOrderStatus(order.status)}
              </span>
              <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                {isOrderPaid(order) ? 'Payment Confirmed' : order.needs_payment ? 'Awaiting Payment' : 'Pending Verification'}
              </p>
            </div>
          </div>

          {/* Line items & Totals */}
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Purchased Items</h2>
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-sm text-[#172337] dark:text-[#F8FAFC]">
              {order.line_items.map((item) => (
                <div key={item.id} className="py-3 flex justify-between gap-4">
                  <div>
                    <span className="font-medium">{item.name}</span>
                    <span className="text-[#526075] dark:text-[#94A3B8] ml-2 tabular-nums">
                      × {item.quantity}
                    </span>
                  </div>
                  <span className="tabular-nums font-medium shrink-0">
                    {formatMoney(item.total, order.currency_symbol, order.currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-1.5 text-sm">
              <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatMoney(order.subtotal, order.currency_symbol, order.currency)}
                </span>
              </div>
              {Number(order.discount_total) > 0 && (
                <div className="flex justify-between text-[#2370F4] dark:text-[#60A5FA]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -{formatMoney(order.discount_total, order.currency_symbol, order.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {formatMoney(order.shipping_total, order.currency_symbol, order.currency)}
                </span>
              </div>
              {Number(order.total_tax) > 0 && (
                <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                  <span>Tax</span>
                  <span className="tabular-nums">
                    {formatMoney(order.total_tax, order.currency_symbol, order.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-[#172337] dark:text-[#F8FAFC] pt-2 border-t border-[#E2E8F0] dark:border-[#25344D]">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatMoney(order.total, order.currency_symbol, order.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Order Downloads if present */}
          {order.downloads && order.downloads.length > 0 && (
            <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
              <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Downloads</h2>
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                {order.downloads.map((d) => (
                  <div
                    key={`${d.download_id}-${d.product_id}`}
                    className="py-3 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC]">
                        {d.download_name}
                      </p>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        {d.product_name} · Remaining: {d.downloads_remaining || 'Unlimited'} · Expires:{' '}
                        {d.access_expires && d.access_expires !== 'never'
                          ? formatDateShort(d.access_expires)
                          : 'Never'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingId === d.download_id}
                      onClick={() => handleDownload(d.download_id, d.download_name)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingId === d.download_id ? 'Downloading...' : 'Download'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Customer-visible Order Notes */}
          {order.notes && order.notes.length > 0 && (
            <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
              <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Order Updates</h2>
              <div className="space-y-3">
                {order.notes.map((note) => (
                  <div
                    key={note.id}
                    className="bg-[#F4F7FC]/60 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1"
                  >
                    <p className="text-[11px] uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                      {formatDateShort(note.date_created)}
                    </p>
                    <p className="text-sm text-[#172337] dark:text-[#F8FAFC] leading-relaxed">
                      {note.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Addresses */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 text-sm space-y-1">
              <h3 className="font-semibold text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                Billing Address
              </h3>
              <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                {order.billing.first_name} {order.billing.last_name}
              </p>
              {order.billing.address_1 && (
                <p className="text-[#526075] dark:text-[#94A3B8]">{order.billing.address_1}</p>
              )}
              {(order.billing.city || order.billing.state) && (
                <p className="text-[#526075] dark:text-[#94A3B8]">
                  {[order.billing.city, order.billing.state, order.billing.country].filter(Boolean).join(', ')}
                </p>
              )}
              {order.billing.email && (
                <p className="text-[#526075] dark:text-[#94A3B8]">{order.billing.email}</p>
              )}
              {order.billing.phone && (
                <p className="text-[#526075] dark:text-[#94A3B8]">{order.billing.phone}</p>
              )}
            </div>

            <OrderShippingSummary order={order} />
          </div>
        </div>
      )}
    </AccountLayout>
  );
}

export function DownloadsPage() {
  const { customer, authLoading, navigate, showToast } = useStore();
  const [downloads, setDownloads] = useState<CustomerDownload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Downloads – My Account – Kira Secret Skincare',
      description: 'Access your authorized Kira Secret Skincare downloadable guides and files.',
      canonicalPath: '/my-account/downloads',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!customer) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiRequest<{ downloads: CustomerDownload[] }>('/api/account/downloads')
      .then((res) => {
        if (!cancelled) setDownloads(res.downloads || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load downloads');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customer, authLoading]);

  const handleDownload = async (item: CustomerDownload) => {
    const key = `${item.order_id}:${item.download_id}`;
    setDownloadingKey(key);
    try {
      await downloadProtectedFile(
        `/api/account/downloads/${encodeURIComponent(item.download_id)}?orderId=${item.order_id}`,
        item.file_name || item.download_name
      );
      showToast(`Downloading ${item.download_name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to download file';
      showToast(msg);
      setError(msg);
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <AccountLayout
      activeSection="downloads"
      heading="Downloads"
      subtitle="Authorized digital guides and files tied to your paid orders"
    >
      {loading ? (
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-14 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-md" />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-sm p-4 rounded-md"
        >
          {error}
        </div>
      ) : downloads.length === 0 ? (
        <div className="bg-[#F4F7FC]/60 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-10 text-center space-y-3">
          <FileText className="w-8 h-8 text-[#2370F4] dark:text-[#60A5FA] mx-auto" />
          <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            No Downloads Available Yet
          </p>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8] max-w-md mx-auto">
            Digital regimen booklets or care guides from eligible orders will appear here once unlocked.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-2 px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
          >
            Explore Formulations
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs uppercase text-[#526075] dark:text-[#94A3B8]">
              <tr>
                <th className="py-3.5 px-5">Product / File</th>
                <th className="py-3.5 px-5">Order</th>
                <th className="py-3.5 px-5">Remaining</th>
                <th className="py-3.5 px-5">Expires</th>
                <th className="py-3.5 px-5 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
              {downloads.map((item) => {
                const key = `${item.order_id}:${item.download_id}`;
                const busy = downloadingKey === key;
                return (
                  <tr key={key}>
                    <td className="py-4 px-5">
                      <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                        {item.download_name}
                      </p>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                        {item.product_name}
                      </p>
                    </td>
                    <td className="py-4 px-5 tabular-nums">
                      <button
                        type="button"
                        onClick={() => navigate(`/my-account/view-order/${item.order_id}`)}
                        className="underline text-[#2370F4] dark:text-[#60A5FA]"
                      >
                        #{item.order_id}
                      </button>
                    </td>
                    <td className="py-4 px-5 tabular-nums text-[#526075] dark:text-[#94A3B8]">
                      {item.downloads_remaining || 'Unlimited'}
                    </td>
                    <td className="py-4 px-5 text-[#526075] dark:text-[#94A3B8] whitespace-nowrap">
                      {item.access_expires && item.access_expires !== 'never'
                        ? formatDateShort(item.access_expires)
                        : 'Never'}
                    </td>
                    <td className="py-4 px-5 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDownload(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{busy ? 'Downloading...' : 'Download'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AccountLayout>
  );
}

export function EditAccountPage() {
  const { customer, refreshSession, showToast } = useStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Account Details – My Account – Kira Secret Skincare',
      description: 'Update your name, display name, email address, and password.',
      canonicalPath: '/my-account/edit-account',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (customer) {
      setFirstName(customer.first_name || '');
      setLastName(customer.last_name || '');
      setDisplayName(
        customer.display_name ||
          `${customer.first_name || ''} ${customer.last_name || ''}`.trim() ||
          customer.username
      );
      setEmail(customer.email || '');
    }
  }, [customer]);

  const inputClass =
    'w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      setError('First name, last name, and email address are required.');
      return;
    }

    const wantsPasswordChange = Boolean(currentPassword || newPassword || confirmPassword);
    if (wantsPasswordChange) {
      if (!currentPassword) {
        setError('Please enter your current password to set a new password.');
        return;
      }
      if (newPassword.length < 8) {
        setError('Your new password must be at least 8 characters long.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('New passwords do not match. Please verify both fields.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ customer: CustomerProfile; sessionToken?: string }>(
        '/api/account/edit-account',
        {
          method: 'PUT',
          body: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            display_name: displayName.trim(),
            email: email.trim(),
            current_password: wantsPasswordChange ? currentPassword : undefined,
            new_password: wantsPasswordChange ? newPassword : undefined,
          },
        }
      );

      if (res.sessionToken) {
        setInMemorySessionToken(res.sessionToken);
      }
      await refreshSession();

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(
        wantsPasswordChange
          ? 'Your account details and password have been updated.'
          : 'Your account details have been saved.'
      );
      showToast('Account details updated');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save account details';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccountLayout
      activeSection="edit-account"
      heading="Account Details"
      subtitle="Manage your profile name, email address, and account password"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 sm:p-8 space-y-6"
      >
        {error && (
          <div
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="bg-[#ECFDF5] dark:bg-[#193328] border border-[#A7F3D0] dark:border-[#265943] text-[#065F46] dark:text-[#A7F3D0] text-xs p-3.5 rounded-md flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="edit-first-name" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              First Name *
            </label>
            <input
              id="edit-first-name"
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="edit-last-name" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Last Name *
            </label>
            <input
              id="edit-last-name"
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-display-name" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Display Name
            </label>
            <input
              id="edit-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputClass}
            />
            <p className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8]">
              How your name appears in your account greeting and verified reviews.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-email" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Email Address *
            </label>
            <input
              id="edit-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="pt-5 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-4">
          <div>
            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
              Password Change
            </h2>
            <p className="text-xs text-[#526075] dark:text-[#94A3B8] mt-0.5">
              Leave these fields blank to keep your current password.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="edit-current-password" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                Current Password
              </label>
              <input
                id="edit-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="edit-new-password" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                  New Password (minimum 8 characters)
                </label>
                <input
                  id="edit-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="edit-confirm-password" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                  Confirm New Password
                </label>
                <input
                  id="edit-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving Changes...' : 'Save Account Details'}
        </button>
      </form>
    </AccountLayout>
  );
}

function AddressEditorForm({
  type,
  initial,
  onSave,
  onCancel,
  saving,
  error,
}: {
  type: 'billing' | 'shipping';
  initial: CustomerAddress;
  onSave: (address: CustomerAddress) => Promise<void>;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
}) {
  const [form, setForm] = useState<CustomerAddress>({
    first_name: initial.first_name || '',
    last_name: initial.last_name || '',
    company: initial.company || '',
    address_1: initial.address_1 || '',
    address_2: initial.address_2 || '',
    city: initial.city || '',
    state: initial.state || (initial.country === 'NG' || !initial.country ? 'Lagos' : ''),
    postcode: initial.postcode || '',
    country: initial.country || 'NG',
    email: initial.email || '',
    phone: initial.phone || '',
  });

  const inputClass =
    'w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(form);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-5"
    >
      <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-4">
        <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
          Edit {type === 'billing' ? 'Billing' : 'Shipping'} Address
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs underline text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
        >
          Cancel
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={`${type}-first-name`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            First Name *
          </label>
          <input
            id={`${type}-first-name`}
            type="text"
            required
            value={form.first_name}
            onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`${type}-last-name`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            Last Name *
          </label>
          <input
            id={`${type}-last-name`}
            type="text"
            required
            value={form.last_name}
            onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${type}-country`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            Country / Region *
          </label>
          <select
            id={`${type}-country`}
            value={form.country}
            onChange={(e) => {
              const nextCountry = e.target.value;
              setForm((f) => ({
                ...f,
                country: nextCountry,
                state:
                  nextCountry === 'NG' && !NIGERIAN_STATES.includes(f.state)
                    ? 'Lagos'
                    : f.state,
              }));
            }}
            className={inputClass}
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${type}-state`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            State / Province *
          </label>
          {form.country === 'NG' ? (
            <select
              id={`${type}-state`}
              required
              value={form.state}
              onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
              className={inputClass}
            >
              <option value="">Select Nigerian State</option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${type}-state`}
              type="text"
              required
              value={form.state}
              onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
              className={inputClass}
            />
          )}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={`${type}-address1`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            Street Address *
          </label>
          <input
            id={`${type}-address1`}
            type="text"
            required
            value={form.address_1}
            onChange={(e) => setForm((f) => ({ ...f, address_1: e.target.value }))}
            placeholder="House number, street name, estate or landmark"
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={`${type}-address2`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            Apartment / Suite / Landmark (optional)
          </label>
          <input
            id={`${type}-address2`}
            type="text"
            value={form.address_2 || ''}
            onChange={(e) => setForm((f) => ({ ...f, address_2: e.target.value }))}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${type}-city`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            City / LGA *
          </label>
          <input
            id={`${type}-city`}
            type="text"
            required
            value={form.city}
            onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            placeholder={form.country === 'NG' ? 'e.g. Lekki, Ikeja, Wuse II' : 'City'}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${type}-postcode`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
            Postal Code (optional)
          </label>
          <input
            id={`${type}-postcode`}
            type="text"
            value={form.postcode || ''}
            onChange={(e) => setForm((f) => ({ ...f, postcode: e.target.value }))}
            className={inputClass}
          />
        </div>

        {type === 'billing' && (
          <>
            <div>
              <label htmlFor={`${type}-phone`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                Phone Number *
              </label>
              <input
                id={`${type}-phone`}
                type="tel"
                required
                value={form.phone || ''}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder={form.country === 'NG' ? '+234 800 000 0000 or 080...' : '+1...'}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor={`${type}-email`} className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                Billing Email *
              </label>
              <input
                id={`${type}-email`}
                type="email"
                required
                value={form.email || ''}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className={inputClass}
              />
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving Address...' : `Save ${type === 'billing' ? 'Billing' : 'Shipping'} Address`}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-sm font-medium rounded-md text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function EditAddressPage() {
  const { customer, refreshSession, showToast } = useStore();
  const [editingType, setEditingType] = useState<'billing' | 'shipping' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Addresses – My Account – Kira Secret Skincare',
      description: 'View and update your WooCommerce billing and shipping addresses.',
      canonicalPath: '/my-account/edit-address',
      noIndex: true,
    });
  }, []);

  const handleSaveAddress = async (type: 'billing' | 'shipping', address: CustomerAddress) => {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await apiRequest<{ customer: CustomerProfile }>('/api/account/edit-address', {
        method: 'PUT',
        body: { type, address },
      });
      await refreshSession();
      setEditingType(null);
      const label = type === 'billing' ? 'Billing address' : 'Shipping address';
      setSuccess(`${label} updated and saved to your WooCommerce profile.`);
      showToast(`${label} saved`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save address');
    } finally {
      setSaving(false);
    }
  };

  const renderAddressSummary = (addr: CustomerAddress | undefined, emptyText: string) => {
    if (!addr || (!addr.address_1 && !addr.city)) {
      return <p className="text-sm text-[#526075] dark:text-[#94A3B8]">{emptyText}</p>;
    }
    return (
      <div className="text-sm space-y-1 text-[#172337] dark:text-[#F8FAFC]">
        {(addr.first_name || addr.last_name) && (
          <p className="font-medium">
            {addr.first_name} {addr.last_name}
          </p>
        )}
        {addr.address_1 && <p className="text-[#526075] dark:text-[#94A3B8]">{addr.address_1}</p>}
        {addr.address_2 && <p className="text-[#526075] dark:text-[#94A3B8]">{addr.address_2}</p>}
        {(addr.city || addr.state) && (
          <p className="text-[#526075] dark:text-[#94A3B8]">
            {[addr.city, addr.state, addr.postcode].filter(Boolean).join(', ')}
          </p>
        )}
        {addr.country && <p className="text-[#526075] dark:text-[#94A3B8]">{addr.country}</p>}
        {addr.phone && <p className="text-[#526075] dark:text-[#94A3B8]">{addr.phone}</p>}
        {addr.email && <p className="text-[#526075] dark:text-[#94A3B8]">{addr.email}</p>}
      </div>
    );
  };

  return (
    <AccountLayout
      activeSection="addresses"
      heading="Addresses"
      subtitle="The following addresses will be used on the checkout page by default"
    >
      {success && (
        <div
          role="status"
          className="bg-[#ECFDF5] dark:bg-[#193328] border border-[#A7F3D0] dark:border-[#265943] text-[#065F46] dark:text-[#A7F3D0] text-xs p-3.5 rounded-md flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {editingType && customer ? (
        <AddressEditorForm
          type={editingType}
          initial={
            editingType === 'billing'
              ? {
                  ...customer.billing,
                  first_name: customer.billing?.first_name || customer.first_name || '',
                  last_name: customer.billing?.last_name || customer.last_name || '',
                  email: customer.billing?.email || customer.email || '',
                  country: customer.billing?.country || 'NG',
                }
              : {
                  ...customer.shipping,
                  first_name: customer.shipping?.first_name || customer.first_name || '',
                  last_name: customer.shipping?.last_name || customer.last_name || '',
                  country: customer.shipping?.country || customer.billing?.country || 'NG',
                }
          }
          onSave={(addr) => handleSaveAddress(editingType, addr)}
          onCancel={() => {
            setEditingType(null);
            setError(null);
          }}
          saving={saving}
          error={error}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-[#25344D] pb-3">
                <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                  Billing Address
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    setEditingType('billing');
                  }}
                  className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  Edit
                </button>
              </div>
              {renderAddressSummary(customer?.billing, 'You have not set up a billing address yet.')}
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSuccess(null);
                setEditingType('billing');
              }}
              className="w-full py-2.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
            >
              Edit Billing Address
            </button>
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-[#25344D] pb-3">
                <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                  Shipping Address
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    setEditingType('shipping');
                  }}
                  className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  Edit
                </button>
              </div>
              {renderAddressSummary(customer?.shipping, 'You have not set up a shipping address yet.')}
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSuccess(null);
                setEditingType('shipping');
              }}
              className="w-full py-2.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
            >
              Edit Shipping Address
            </button>
          </div>
        </div>
      )}
    </AccountLayout>
  );
}

export function PaymentMethodsPage({
  mode = 'list',
}: {
  mode?: 'list' | 'add' | 'delete' | 'default';
}) {
  const { customer, authLoading, navigate, showToast } = useStore();
  const [methods, setMethods] = useState<SavedPaymentMethod[]>([]);
  const [capabilities, setCapabilities] = useState<PaymentTokenCapabilities | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [gatewayId, setGatewayId] = useState('');
  const [gatewayToken, setGatewayToken] = useState('');
  const [label, setLabel] = useState('');
  const [brand, setBrand] = useState('');
  const [last4, setLast4] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const titlePrefix =
      mode === 'add'
        ? 'Add Payment Method'
        : mode === 'delete'
          ? 'Delete Payment Method'
          : mode === 'default'
            ? 'Default Payment Method'
            : 'Payment Methods';
    applyPageSeo({
      title: `${titlePrefix} – My Account – Kira Secret Skincare`,
      description: 'Manage your saved gateway payment methods.',
      canonicalPath:
        mode === 'add'
          ? '/my-account/add-payment-method'
          : mode === 'delete'
            ? '/my-account/delete-payment-method'
            : mode === 'default'
              ? '/my-account/set-default-payment-method'
              : '/my-account/payment-methods',
      noIndex: true,
    });
  }, [mode]);

  const loadPaymentMethods = useCallback(async () => {
    if (!customer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        methods: SavedPaymentMethod[];
        capabilities: PaymentTokenCapabilities;
      }>('/api/account/payment-methods');
      setMethods(res.methods || []);
      setCapabilities(res.capabilities || null);
      const firstTokenGateway = res.capabilities?.supportedGateways?.find(
        (g) => g.supportsTokenization
      );
      if (firstTokenGateway) {
        setGatewayId(firstTokenGateway.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved payment methods');
    } finally {
      setLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    if (!authLoading) {
      loadPaymentMethods();
    }
  }, [authLoading, loadPaymentMethods]);

  const handleAddToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      await apiRequest<{ method: SavedPaymentMethod }>('/api/account/payment-methods/add', {
        method: 'POST',
        body: {
          gateway_id: gatewayId,
          token: gatewayToken.trim(),
          label: label.trim() || undefined,
          brand: brand.trim() || undefined,
          last4: last4.trim() || undefined,
        },
      });
      setGatewayToken('');
      setLabel('');
      setBrand('');
      setLast4('');
      setStatusMessage('Saved payment token added to your account.');
      showToast('Payment method added');
      await loadPaymentMethods();
      if (mode === 'add') {
        navigate('/my-account/payment-methods');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add payment method');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteToken = async (tokenId: number) => {
    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/account/payment-methods/delete', {
        method: 'POST',
        body: { tokenId },
      });
      setConfirmDeleteId(null);
      setStatusMessage('Payment method removed.');
      showToast('Payment method deleted');
      await loadPaymentMethods();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete payment method');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (tokenId: number) => {
    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/account/payment-methods/default', {
        method: 'POST',
        body: { tokenId },
      });
      setStatusMessage('Default payment method updated.');
      showToast('Default payment method updated');
      await loadPaymentMethods();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update default payment method');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccountLayout
      activeSection="payment-methods"
      heading={
        mode === 'add'
          ? 'Add Payment Method'
          : mode === 'delete'
            ? 'Delete Payment Method'
            : mode === 'default'
              ? 'Default Payment Method'
              : 'Payment Methods'
      }
      subtitle="Gateway-tokenized payment methods supported by your WooCommerce checkout gateways"
    >
      {error && (
        <div
          role="alert"
          className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="bg-[#ECFDF5] dark:bg-[#193328] border border-[#A7F3D0] dark:border-[#265943] text-[#065F46] dark:text-[#A7F3D0] text-xs p-3.5 rounded-md flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3 animate-pulse">
          <div className="h-10 w-60 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
          <div className="h-24 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Saved methods list */}
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#25344D] pb-4">
              <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                Saved Payment Methods
              </h2>
              {capabilities?.supported && mode !== 'add' && (
                <button
                  type="button"
                  onClick={() => navigate('/my-account/add-payment-method')}
                  className="px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md whitespace-nowrap"
                >
                  Add Payment Method
                </button>
              )}
            </div>

            {methods.length === 0 ? (
              <div className="py-4 space-y-2 text-sm text-[#526075] dark:text-[#94A3B8]">
                <p>No saved payment methods are stored on your account.</p>
                {capabilities && !capabilities.supported && (
                  <p className="text-xs leading-relaxed">
                    {capabilities.reason}
                  </p>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                {methods.map((method) => (
                  <div
                    key={method.id}
                    className="py-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {method.label}
                        </span>
                        {method.is_default && (
                          <span className="px-2 py-0.5 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-[11px] font-medium text-[#2370F4] dark:text-[#60A5FA]">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        Gateway: {method.gateway_id}
                        {method.expiry_month && method.expiry_year
                          ? ` · Expires ${method.expiry_month}/${method.expiry_year}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {!method.is_default && capabilities?.supported && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSetDefault(method.id)}
                          className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
                        >
                          Set Default
                        </button>
                      )}

                      {confirmDeleteId === method.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleDeleteToken(method.id)}
                            className="px-3 py-1.5 bg-[#991B1B] text-white rounded-md text-xs font-medium"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(method.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#3A1E1E]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gateway tokenization status / add form */}
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                  Gateway Tokenization Status
                </h3>
                <p className="text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  {capabilities?.reason ||
                    'Checking active WooCommerce gateways for tokenization support.'}
                </p>
              </div>
            </div>

            {capabilities && capabilities.supportedGateways.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {capabilities.supportedGateways.map((gw) => (
                  <div
                    key={gw.id}
                    className="bg-[#F4F7FC]/60 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3 text-xs space-y-0.5"
                  >
                    <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">{gw.title}</p>
                    <p className="text-[#526075] dark:text-[#94A3B8]">
                      {gw.supportsTokenization
                        ? 'Supports tokenized payment methods'
                        : 'Hosted checkout / manual verification (no vaulting)'}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {capabilities?.supported && (
              <form onSubmit={handleAddToken} className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-4">
                <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                  Only verified gateway payment tokens are accepted. Full card numbers and CVV codes are never transmitted or stored.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pm-gateway" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                      Gateway *
                    </label>
                    <select
                      id="pm-gateway"
                      required
                      value={gatewayId}
                      onChange={(e) => setGatewayId(e.target.value)}
                      className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                    >
                      {capabilities.supportedGateways
                        .filter((g) => g.supportsTokenization)
                        .map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pm-token" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                      Gateway Token *
                    </label>
                    <input
                      id="pm-token"
                      type="text"
                      required
                      value={gatewayToken}
                      onChange={(e) => setGatewayToken(e.target.value)}
                      placeholder="tok_..."
                      className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                    />
                  </div>

                  <div>
                    <label htmlFor="pm-brand" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                      Brand Label (optional)
                    </label>
                    <input
                      id="pm-brand"
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder="Visa / Mastercard"
                      className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                    />
                  </div>

                  <div>
                    <label htmlFor="pm-last4" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                      Last 4 Digits (display label only)
                    </label>
                    <input
                      id="pm-last4"
                      type="text"
                      maxLength={4}
                      pattern="\d{4}"
                      value={last4}
                      onChange={(e) => setLast4(e.target.value)}
                      placeholder="4242"
                      className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC] tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60"
                >
                  {submitting ? 'Saving Token...' : 'Save Payment Token'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </AccountLayout>
  );
}

export function LostPasswordPage() {
  const { navigate, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Lost Password – My Account – Kira Secret Skincare',
      description: 'Reset the password for your Kira Secret Skincare customer account.',
      canonicalPath: '/my-account/lost-password',
      noIndex: true,
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const trimmed = email.trim();
      const res = await apiRequest<{ message: string }>('/api/auth/lost-password', {
        method: 'POST',
        body: { email: trimmed, identifier: trimmed },
      });
      setMessage(res.message);
      showToast('Password reset instructions processed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process password reset');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">
            <Lock className="w-3.5 h-3.5" />
            <span>Password Recovery</span>
          </div>
          <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
            Lost Your Password?
          </h1>
          <p className="text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Enter your account email address or WordPress username. If a matching account exists, WordPress will send password reset instructions.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3 rounded-md"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="bg-[#ECFDF5] dark:bg-[#193328] border border-[#A7F3D0] dark:border-[#265943] text-[#065F46] dark:text-[#A7F3D0] text-xs p-3.5 rounded-md"
          >
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="lost-pw-email" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Email Address or Username
            </label>
            <input
              id="lost-pw-email"
              type="text"
              inputMode="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com or username"
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-[#2370F4] text-[#FFFFFF] text-sm font-medium rounded-md hover:bg-[#1B5CD1] transition-colors disabled:opacity-60"
          >
            {busy ? 'Submitting...' : 'Reset Password'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="underline hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Back to Sign In
          </button>
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="underline hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Create Account
          </button>
        </div>
      </div>
    </div>
  );
}

export function TrackOrderPage() {
  const { navigate } = useStore();
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foundOrder, setFoundOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Track Your Order – Kira Secret Skincare',
      description: 'Check live order and delivery status using your Kira Secret Skincare order number and email address.',
      canonicalPath: '/track-order',
    });
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFoundOrder(null);
    setSearching(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>('/api/orders/lookup', {
        method: 'POST',
        body: { orderNumber, email },
      });
      setFoundOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-6">
        <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">Customer Care</p>
        <h1 className="mt-1 font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">Track Your Order</h1>
        <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8]">
          Enter your order number and the billing email address used at checkout to check live WooCommerce status.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 sm:p-8 space-y-4"
      >
        {error && (
          <div
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-order-number" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Order Number *
            </label>
            <input
              id="track-order-number"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. 13842"
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>
          <div>
            <label htmlFor="track-order-email" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Billing Email *
            </label>
            <input
              id="track-order-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={searching}
          className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60"
        >
          {searching ? 'Checking Status...' : 'Check Order Status'}
        </button>
      </form>

      {foundOrder && (
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                Placed {formatDateShort(foundOrder.date_created)}
              </p>
              <h2 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                Order #{foundOrder.number}
              </h2>
            </div>
            <span className="text-sm font-medium text-[#2370F4] dark:text-[#60A5FA]">
              {formatOrderStatus(foundOrder.status)}
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-sm text-[#172337] dark:text-[#F8FAFC]">
            {foundOrder.line_items.map((item) => (
              <div key={item.id} className="py-3 flex justify-between gap-4">
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="tabular-nums font-medium shrink-0">
                  {formatMoney(item.total, foundOrder.currency_symbol, foundOrder.currency)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] flex justify-between font-semibold text-base text-[#172337] dark:text-[#F8FAFC]">
            <span>Total</span>
            <span className="tabular-nums">
              {formatMoney(foundOrder.total, foundOrder.currency_symbol, foundOrder.currency)}
            </span>
          </div>

          {foundOrder.shipping?.city && (
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
              Destination: {foundOrder.shipping.city}, {foundOrder.shipping.state}
            </p>
          )}

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              Continue Shopping
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC] text-xs font-medium rounded-md hover:bg-[#F4F7FC] dark:hover:bg-[#2A241E]"
            >
              Need Help With This Order?
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
