import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Heart, LogOut, Package, RotateCcw, Search, User } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { formatDateShort, formatMoney, formatOrderStatus } from '../lib/format';
import { applyPageSeo } from '../lib/seo';
import type { OrderRecord } from '../types/commerce';

export function MyAccountPage() {
  const { customer, authLoading, wishlistIds, logoutCustomer, refreshSession, navigate, showToast } =
    useStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [address1, setAddress1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postcode, setPostcode] = useState('');
  const [country, setCountry] = useState('NG');

  const [separateShipping, setSeparateShipping] = useState(false);
  const [shipAddress1, setShipAddress1] = useState('');
  const [shipCity, setShipCity] = useState('');
  const [shipState, setShipState] = useState('');
  const [shipPostcode, setShipPostcode] = useState('');
  const [shipCountry, setShipCountry] = useState('NG');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'My Account – Kira Secret Skincare',
      description: 'Manage your Kira Secret Skincare profile, addresses, and saved preferences.',
      canonicalPath: '/my-account',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (customer) {
      setFirstName(customer.first_name || '');
      setLastName(customer.last_name || '');
      setPhone(customer.billing?.phone || '');
      setAddress1(customer.billing?.address_1 || '');
      setCity(customer.billing?.city || '');
      setStateName(customer.billing?.state || '');
      setPostcode(customer.billing?.postcode || '');
      setCountry(customer.billing?.country || 'NG');

      const sAddr = customer.shipping?.address_1 || '';
      const sCity = customer.shipping?.city || '';
      const hasDiffShipping =
        Boolean(sAddr) &&
        (sAddr !== (customer.billing?.address_1 || '') || sCity !== (customer.billing?.city || ''));
      setSeparateShipping(hasDiffShipping);
      setShipAddress1(sAddr || customer.billing?.address_1 || '');
      setShipCity(sCity || customer.billing?.city || '');
      setShipState(customer.shipping?.state || customer.billing?.state || '');
      setShipPostcode(customer.shipping?.postcode || customer.billing?.postcode || '');
      setShipCountry(customer.shipping?.country || customer.billing?.country || 'NG');
    }
  }, [customer]);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-sm text-[#57534E] dark:text-[#B5ABA0]">
        Loading account...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">Sign in to Your Account</h1>
        <p className="text-sm text-[#57534E] dark:text-[#B5ABA0]">
          Access your saved shipping details, wishlist, and WooCommerce order history.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="px-6 py-3 border border-[#E6DFD5] dark:border-[#322C26] text-sm text-[#1C1917] dark:text-[#F5F1EB] rounded-md hover:bg-[#F3EFE9] dark:hover:bg-[#221E1A] transition-colors"
          >
            Register
          </button>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    try {
      await apiRequest('/api/account/profile', {
        method: 'PUT',
        body: {
          first_name: firstName,
          last_name: lastName,
          billing: {
            first_name: firstName,
            last_name: lastName,
            phone,
            address_1: address1,
            city,
            state: stateName,
            postcode,
            country,
          },
          shipping: separateShipping
            ? {
                first_name: firstName,
                last_name: lastName,
                address_1: shipAddress1,
                city: shipCity,
                state: shipState,
                postcode: shipPostcode,
                country: shipCountry,
              }
            : {
                first_name: firstName,
                last_name: lastName,
                address_1: address1,
                city,
                state: stateName,
                postcode,
                country,
              },
        },
      });
      await refreshSession();
      showToast('Account profile updated');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save profile';
      setSaveError(msg);
      showToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]';

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">Account Overview</p>
          <h1 className="mt-1 font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">
            {customer.first_name} {customer.last_name}
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#B5ABA0]">{customer.email}</p>
        </div>

        <button
          type="button"
          onClick={async () => {
            await logoutCustomer();
            navigate('/');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#221E1A] transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8">
        <nav aria-label="Account navigation" className="md:col-span-4 space-y-2">
          <button
            type="button"
            onClick={() => navigate('/my-account')}
            className="w-full flex items-center gap-3 px-4 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] rounded-md text-sm font-medium"
          >
            <User className="w-4 h-4" />
            <span>Profile &amp; Addresses</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/my-account/orders')}
            className="w-full flex items-center gap-3 px-4 py-3 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] rounded-md text-sm font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#2A241E] transition-colors"
          >
            <Package className="w-4 h-4" />
            <span>Order History</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/wishlist')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] rounded-md text-sm font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#2A241E] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Heart className="w-4 h-4" />
              <span>Saved Wishlist</span>
            </span>
            <span className="text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums">{wishlistIds.length}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="w-full flex items-center gap-3 px-4 py-3 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] rounded-md text-sm font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#2A241E] transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>Track Order by Number</span>
          </button>
        </nav>

        <form
          onSubmit={handleSave}
          className="md:col-span-8 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 space-y-5"
        >
          <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Billing &amp; Shipping Details</h2>

          {saveError && (
            <div
              role="alert"
              className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3 rounded-md"
            >
              {saveError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="acc-first-name" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                First Name
              </label>
              <input
                id="acc-first-name"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-last-name" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                Last Name
              </label>
              <input
                id="acc-last-name"
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-phone" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                Phone Number
              </label>
              <input
                id="acc-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-country" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                Country
              </label>
              <select
                id="acc-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className={inputClass}
              >
                <option value="NG">Nigeria (NG)</option>
                <option value="GB">United Kingdom (GB)</option>
                <option value="US">United States (US)</option>
                <option value="CA">Canada (CA)</option>
                <option value="GH">Ghana (GH)</option>
                <option value="CM">Cameroon (CM)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="acc-address1" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                Street Address
              </label>
              <input
                id="acc-address1"
                type="text"
                value={address1}
                onChange={(e) => setAddress1(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-city" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                City
              </label>
              <input
                id="acc-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-state" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                State / Region
              </label>
              <input
                id="acc-state"
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="acc-postcode" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                Postal Code
              </label>
              <input
                id="acc-postcode"
                type="text"
                value={postcode}
                onChange={(e) => setPostcode(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] cursor-pointer">
              <input
                type="checkbox"
                checked={separateShipping}
                onChange={(e) => setSeparateShipping(e.target.checked)}
                className="accent-[#7C5C3E]"
              />
              <span>Save a different default shipping address</span>
            </label>

            {separateShipping && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="sm:col-span-2">
                  <label htmlFor="acc-ship-address1" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Shipping Street Address
                  </label>
                  <input
                    id="acc-ship-address1"
                    type="text"
                    value={shipAddress1}
                    onChange={(e) => setShipAddress1(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="acc-ship-city" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Shipping City
                  </label>
                  <input
                    id="acc-ship-city"
                    type="text"
                    value={shipCity}
                    onChange={(e) => setShipCity(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="acc-ship-state" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Shipping State
                  </label>
                  <input
                    id="acc-ship-state"
                    type="text"
                    value={shipState}
                    onChange={(e) => setShipState(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="acc-ship-postcode" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Shipping Postal Code
                  </label>
                  <input
                    id="acc-ship-postcode"
                    type="text"
                    value={shipPostcode}
                    onChange={(e) => setShipPostcode(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="acc-ship-country" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Shipping Country
                  </label>
                  <select
                    id="acc-ship-country"
                    value={shipCountry}
                    onChange={(e) => setShipCountry(e.target.value)}
                    className={inputClass}
                  >
                    <option value="NG">Nigeria (NG)</option>
                    <option value="GB">United Kingdom (GB)</option>
                    <option value="US">United States (US)</option>
                    <option value="CA">Canada (CA)</option>
                    <option value="GH">Ghana (GH)</option>
                    <option value="CM">Cameroon (CM)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function OrderHistoryPage() {
  const { customer, authLoading, navigate } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'processing' | 'completed' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    applyPageSeo({
      title: 'Order History – Kira Secret Skincare',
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
    apiRequest<{ orders: OrderRecord[] }>('/api/account/orders')
      .then((res) => {
        if (!cancelled) setOrders(res.orders || []);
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
  }, [customer, authLoading]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        const matchesNumber = String(o.number).toLowerCase().includes(q);
        const matchesItem = o.line_items.some((li) => li.name.toLowerCase().includes(q));
        return matchesNumber || matchesItem;
      }
      return true;
    });
  }, [orders, statusFilter, searchQuery]);

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-sm text-[#57534E] dark:text-[#B5ABA0]">
        Loading orders...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">Sign In Required</h1>
        <p className="text-sm text-[#57534E] dark:text-[#B5ABA0]">
          Please sign in to view your historical WooCommerce orders.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm rounded-md"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-6">
        <div>
          <h1 className="font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Order History</h1>
          <p className="mt-1 text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums">
            {orders.length} total order{orders.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/my-account')}
          className="text-xs underline text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
        >
          Back to Account
        </button>
      </div>

      {orders.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE9] dark:bg-[#1B1815] rounded-lg">
            {(['all', 'processing', 'completed', 'pending'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  statusFilter === status
                    ? 'bg-white dark:bg-[#221E1A] text-[#1C1917] dark:text-[#F5F1EB] shadow-xs'
                    : 'text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-64">
            <label htmlFor="order-history-search" className="sr-only">
              Search orders by number or product
            </label>
            <input
              id="order-history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order # or product..."
              className="w-full bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-xs text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>
        </div>
      )}

      {error ? (
        <div
          role="alert"
          className="mt-6 bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-sm p-4 rounded-md"
        >
          {error}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="mt-10 bg-[#F3EFE9]/60 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-10 text-center">
          <p className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
            {orders.length === 0 ? 'No orders found' : 'No matching orders'}
          </p>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0]">
            {orders.length === 0
              ? 'Orders placed with your account will appear here.'
              : 'Adjust your status filter or search query to view your other orders.'}
          </p>
          {orders.length === 0 ? (
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-5 px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs rounded-md"
            >
              Shop Now
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="mt-5 px-5 py-2.5 border border-[#E6DFD5] dark:border-[#322C26] text-xs rounded-md text-[#1C1917] dark:text-[#F5F1EB]"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E6DFD5] dark:border-[#322C26] text-xs uppercase text-[#57534E] dark:text-[#B5ABA0]">
              <tr>
                <th className="py-3.5 px-5">Order</th>
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-5">Status</th>
                <th className="py-3.5 px-5">Total</th>
                <th className="py-3.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DFD5] dark:divide-[#322C26] text-[#1C1917] dark:text-[#F5F1EB]">
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td className="py-4 px-5 font-medium tabular-nums">#{order.number}</td>
                  <td className="py-4 px-5 text-[#57534E] dark:text-[#B5ABA0]">{formatDateShort(order.date_created)}</td>
                  <td className="py-4 px-5">{formatOrderStatus(order.status)}</td>
                  <td className="py-4 px-5 font-medium tabular-nums">
                    {formatMoney(order.total, order.currency_symbol, order.currency)}
                  </td>
                  <td className="py-4 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(`/my-account/orders/${order.id}`)}
                      className="text-xs underline text-[#1C1917] dark:text-[#F5F1EB] hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function OrderDetailPage({ orderId }: { orderId: number }) {
  const { customer, authLoading, navigate, addToCart, showToast } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [reordering, setReordering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: `Order #${orderId} – Kira Secret Skincare`,
      description: 'Order details and shipping summary.',
      canonicalPath: `/my-account/orders/${orderId}`,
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

  if (authLoading || loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-sm text-[#57534E] dark:text-[#B5ABA0]">
        Loading order details...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">Order Details Unavailable</h1>
        <p className="text-sm text-[#57534E] dark:text-[#B5ABA0]">
          {error || 'Please sign in as the order owner to view this order.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/my-account/orders')}
          className="px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs rounded-md"
        >
          Back to Order History
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/my-account/orders')}
          className="inline-flex items-center gap-1.5 text-xs text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Order History</span>
        </button>

        {order.line_items.length > 0 && (
          <button
            type="button"
            disabled={reordering}
            onClick={handleReorder}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{reordering ? 'Adding to Bag...' : 'Reorder Items'}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-5">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">
            Placed {formatDateShort(order.date_created)}
          </p>
          <h1 className="font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB] tabular-nums">
            Order #{order.number}
          </h1>
        </div>
        <div className="text-right">
          <span className="text-sm font-medium text-[#7C5C3E] dark:text-[#C7A07A] block">
            {formatOrderStatus(order.status)}
          </span>
          {order.payment_method_title && (
            <span className="text-xs text-[#57534E] dark:text-[#B5ABA0]">{order.payment_method_title}</span>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 space-y-4">
        <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Items</h2>
        <div className="divide-y divide-[#E6DFD5] dark:divide-[#322C26] text-sm text-[#1C1917] dark:text-[#F5F1EB]">
          {order.line_items.map((item) => (
            <div key={item.id} className="py-3 flex justify-between gap-4">
              <span>
                {item.name} × {item.quantity}
              </span>
              <span className="tabular-nums font-medium shrink-0">
                {formatMoney(item.total, order.currency_symbol, order.currency)}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-1.5 text-sm">
          <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
            <span>Subtotal</span>
            <span className="tabular-nums">
              {formatMoney(order.subtotal, order.currency_symbol, order.currency)}
            </span>
          </div>
          {Number(order.discount_total) > 0 && (
            <div className="flex justify-between text-[#7C5C3E] dark:text-[#C7A07A]">
              <span>Discount</span>
              <span className="tabular-nums">
                -{formatMoney(order.discount_total, order.currency_symbol, order.currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
            <span>Shipping</span>
            <span className="tabular-nums">
              {formatMoney(order.shipping_total, order.currency_symbol, order.currency)}
            </span>
          </div>
          <div className="flex justify-between font-semibold text-base text-[#1C1917] dark:text-[#F5F1EB] pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
            <span>Total</span>
            <span className="tabular-nums">
              {formatMoney(order.total, order.currency_symbol, order.currency)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-5 text-sm space-y-1">
          <h3 className="font-semibold text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">
            Billing Address
          </h3>
          <p className="font-medium text-[#1C1917] dark:text-[#F5F1EB]">
            {order.billing.first_name} {order.billing.last_name}
          </p>
          <p className="text-[#57534E] dark:text-[#B5ABA0]">{order.billing.address_1}</p>
          <p className="text-[#57534E] dark:text-[#B5ABA0]">
            {order.billing.city}, {order.billing.state}
          </p>
          {order.billing.phone && <p className="text-[#57534E] dark:text-[#B5ABA0]">{order.billing.phone}</p>}
        </div>

        <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-5 text-sm space-y-1">
          <h3 className="font-semibold text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">
            Shipping Address
          </h3>
          <p className="font-medium text-[#1C1917] dark:text-[#F5F1EB]">
            {order.shipping.first_name} {order.shipping.last_name}
          </p>
          <p className="text-[#57534E] dark:text-[#B5ABA0]">{order.shipping.address_1}</p>
          <p className="text-[#57534E] dark:text-[#B5ABA0]">
            {order.shipping.city}, {order.shipping.state}
          </p>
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
      <div className="border-b border-[#E6DFD5] dark:border-[#322C26] pb-6">
        <p className="text-xs uppercase tracking-wider text-[#7C5C3E] dark:text-[#C7A07A]">Customer Care</p>
        <h1 className="mt-1 font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Track Your Order</h1>
        <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0]">
          Enter your order number and the billing email address used at checkout to check live WooCommerce status.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 sm:p-8 space-y-4"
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
            <label htmlFor="track-order-number" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Order Number *
            </label>
            <input
              id="track-order-number"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. 13842"
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>
          <div>
            <label htmlFor="track-order-email" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Billing Email *
            </label>
            <input
              id="track-order-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={searching}
          className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60"
        >
          {searching ? 'Checking Status...' : 'Check Order Status'}
        </button>
      </form>

      {foundOrder && (
        <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">
                Placed {formatDateShort(foundOrder.date_created)}
              </p>
              <h2 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB] tabular-nums">
                Order #{foundOrder.number}
              </h2>
            </div>
            <span className="text-sm font-medium text-[#7C5C3E] dark:text-[#C7A07A]">
              {formatOrderStatus(foundOrder.status)}
            </span>
          </div>

          <div className="divide-y divide-[#E6DFD5] dark:divide-[#322C26] text-sm text-[#1C1917] dark:text-[#F5F1EB]">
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

          <div className="pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] flex justify-between font-semibold text-base text-[#1C1917] dark:text-[#F5F1EB]">
            <span>Total</span>
            <span className="tabular-nums">
              {formatMoney(foundOrder.total, foundOrder.currency_symbol, foundOrder.currency)}
            </span>
          </div>

          {foundOrder.shipping?.city && (
            <p className="text-xs text-[#57534E] dark:text-[#B5ABA0]">
              Destination: {foundOrder.shipping.city}, {foundOrder.shipping.state}
            </p>
          )}

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md"
            >
              Continue Shopping
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="px-5 py-2.5 border border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] text-xs font-medium rounded-md hover:bg-[#F3EFE9] dark:hover:bg-[#2A241E]"
            >
              Need Help With This Order?
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
