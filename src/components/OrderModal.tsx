import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock, Minus, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { cachedApiFetch } from '../lib/clientCache';
import { formatMoney, formatOrderStatus } from '../lib/format';
import type { OrderRecord, PaymentGatewayInfo, ShippingCalculationResult } from '../types/commerce';
import { SmartImage } from './SmartImage';

const CHECKOUT_DRAFT_KEY = 'kira_checkout_draft_v1';

interface CheckoutDraft {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  stateName: string;
  postcode: string;
  country: string;
  customerNote: string;
}

function readCheckoutDraft(): Partial<CheckoutDraft> {
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Partial<CheckoutDraft>) : {};
  } catch {
    return {};
  }
}

export function OrderModal() {
  const {
    orderModalOpen,
    closeOrderModal,
    cart,
    cartSyncing,
    customer,
    updateCartQuantity,
    selectShippingRate,
    updateCartShippingAddress,
    applyCoupon,
    refreshCart,
    navigate,
    showToast,
    currency,
    formatPrice,
    shippingConfig,
  } = useStore();

  const [gateways, setGateways] = useState<PaymentGatewayInfo[]>([]);
  const [selectedGateway, setSelectedGateway] = useState('nomba');
  const [couponCode, setCouponCode] = useState('');

  const [firstName, setFirstName] = useState(() => readCheckoutDraft().firstName || '');
  const [lastName, setLastName] = useState(() => readCheckoutDraft().lastName || '');
  const [email, setEmail] = useState(() => readCheckoutDraft().email || '');
  const [phone, setPhone] = useState(() => readCheckoutDraft().phone || '');
  const [address1, setAddress1] = useState(() => readCheckoutDraft().address1 || '');
  const [address2, setAddress2] = useState(() => readCheckoutDraft().address2 || '');
  const [city, setCity] = useState(() => readCheckoutDraft().city || '');
  const [stateName, setStateName] = useState(() => readCheckoutDraft().stateName || '');
  const [postcode, setPostcode] = useState(() => readCheckoutDraft().postcode || '');
  const [country, setCountry] = useState(() => readCheckoutDraft().country || 'NG');
  const [customerNote, setCustomerNote] = useState(() => readCheckoutDraft().customerNote || '');

  const [zoneEstimate, setZoneEstimate] = useState<ShippingCalculationResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!orderModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOrderModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orderModalOpen, closeOrderModal]);

  useEffect(() => {
    if (!orderModalOpen) {
      setCreatedOrder(null);
      setError(null);
      setPaymentMessage(null);
      return;
    }

    cachedApiFetch<{ gateways: PaymentGatewayInfo[] }>(
      'payment:gateways',
      '/api/payment/gateways',
      { ttlMs: 1000 * 60 * 10 }
    )
      .then((res) => {
        const list = res.gateways || [];
        setGateways(list);
        const preferred =
          list.find((g) => g.isDefault) ||
          list.find((g) => g.configured) ||
          list[0];
        if (preferred?.id) {
          setSelectedGateway((prev) => prev || preferred.id);
        }
      })
      .catch(() => null);
  }, [orderModalOpen]);

  useEffect(() => {
    if (customer) {
      setFirstName((v) => v || customer.first_name || customer.billing.first_name);
      setLastName((v) => v || customer.last_name || customer.billing.last_name);
      setEmail((v) => v || customer.email || customer.billing.email || '');
      setPhone((v) => v || customer.billing.phone || '');
      setAddress1((v) => v || customer.billing.address_1 || '');
      setCity((v) => v || customer.billing.city || '');
      setStateName((v) => v || customer.billing.state || '');
      setPostcode((v) => v || customer.billing.postcode || '');
    }
  }, [customer]);

  // Persist non-sensitive delivery draft in browser memory so repeat orders open pre-filled
  useEffect(() => {
    if (!orderModalOpen) return;
    try {
      localStorage.setItem(
        CHECKOUT_DRAFT_KEY,
        JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          address1,
          address2,
          city,
          stateName,
          postcode,
          country,
          customerNote,
        } satisfies CheckoutDraft)
      );
    } catch {
      // ignore storage errors
    }
  }, [
    orderModalOpen,
    firstName,
    lastName,
    email,
    phone,
    address1,
    address2,
    city,
    stateName,
    postcode,
    country,
    customerNote,
  ]);

  useEffect(() => {
    if (!orderModalOpen || !cart.items.length) return;
    apiRequest<ShippingCalculationResult>('/api/shipping/calculate', {
      method: 'POST',
      body: {
        country: country || 'NG',
        state: stateName,
        subtotalNgn: Number(cart.totals.subtotal || 0),
      },
    })
      .then((res) => setZoneEstimate(res))
      .catch(() => null);
  }, [orderModalOpen, cart.items.length, cart.totals.subtotal, country, stateName]);

  if (!orderModalOpen) return null;

  const syncShippingRates = async (nextCountry = country) => {
    if (!stateName.trim() && !city.trim() && !postcode.trim()) return;
    await updateCartShippingAddress({
      country: nextCountry || 'NG',
      state: stateName,
      city,
      postcode,
      address_1: address1,
    }).catch(() => null);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPaymentMessage(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<{ order: OrderRecord }>('/api/checkout', {
        method: 'POST',
        body: {
          billing: {
            first_name: firstName,
            last_name: lastName,
            email,
            phone,
            address_1: address1,
            address_2: address2,
            city,
            state: stateName,
            postcode,
            country,
          },
          shipToDifferentAddress: false,
          customerNote,
          paymentMethod: selectedGateway,
        },
      });

      setCreatedOrder(res.order);
      await refreshCart();

      if (selectedGateway.toLowerCase().includes('nomba')) {
        try {
          const nomba = await apiRequest<{ checkoutLink: string; orderReference: string }>(
            '/api/payment/nomba/initiate',
            {
              method: 'POST',
              body: { orderId: res.order.id, email },
            }
          );
          window.location.assign(nomba.checkoutLink);
          return;
        } catch (payErr) {
          setPaymentMessage(
            payErr instanceof Error
              ? payErr.message
              : 'Payment gateway requires configuration before charging.'
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]';

  const matchedGateway = createdOrder
    ? gateways.find((g) => g.id === createdOrder.payment_method)
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5">
      <div
        aria-hidden="true"
        onClick={closeOrderModal}
        className="fixed inset-0 bg-[#1C1917]/55 dark:bg-black/75 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={createdOrder ? `Order #${createdOrder.number}` : 'Express Order Checkout'}
        className="relative w-full max-w-5xl max-h-[92vh] bg-[#FAF8F5] dark:bg-[#12100E] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6DFD5] dark:border-[#322C26] flex items-center justify-between gap-4 bg-white/75 dark:bg-[#1B1815]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#7C5C3E] dark:text-[#C7A07A]">
              {createdOrder ? 'Order Confirmation' : 'Express Order Checkout'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#1C1917] dark:text-[#F5F1EB]">
              {createdOrder ? `Order #${createdOrder.number}` : 'Complete Your Order'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {!createdOrder && (
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="hidden sm:inline-block text-xs underline text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
              >
                Full checkout page
              </button>
            )}
            <button
              type="button"
              onClick={closeOrderModal}
              aria-label="Close order modal"
              className="p-2 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB] rounded-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7">
          {createdOrder ? (
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="flex items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-4">
                <div className="flex items-center gap-2.5 text-[#166534] dark:text-[#86EFAC]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-medium">Your order has been placed successfully.</span>
                </div>
                <span className="text-xs font-medium text-[#7C5C3E] dark:text-[#C7A07A]">
                  {formatOrderStatus(createdOrder.status)}
                </span>
              </div>

              {matchedGateway && (
                <div className="bg-[#F3EFE9]/70 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-5 text-xs text-[#1C1917] dark:text-[#F5F1EB] space-y-3">
                  <div>
                    <p className="font-semibold text-sm">Payment Method: {matchedGateway.title}</p>
                    {(matchedGateway.instructions || matchedGateway.description) && (
                      <p className="text-[#57534E] dark:text-[#B5ABA0] mt-1">
                        {matchedGateway.instructions || matchedGateway.description}
                      </p>
                    )}
                  </div>

                  {matchedGateway.bankAccounts && matchedGateway.bankAccounts.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                      {matchedGateway.bankAccounts.map((acct) => (
                        <div
                          key={acct.id}
                          className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md p-3 space-y-1"
                        >
                          <p className="font-semibold">
                            {acct.bankName} ({acct.currency})
                          </p>
                          <p className="text-[#57534E] dark:text-[#B5ABA0]">{acct.accountName}</p>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="font-mono font-semibold text-sm tabular-nums">
                              {acct.accountNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(acct.accountNumber).catch(() => null);
                                showToast('Account number copied');
                              }}
                              className="underline text-[#7C5C3E] dark:text-[#C7A07A]"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchedGateway.remittanceDetails && (
                    <div className="space-y-1 pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                      <p className="font-semibold uppercase tracking-wider text-[11px] text-[#7C5C3E] dark:text-[#C7A07A]">
                        Western Union Receiver
                      </p>
                      <p>
                        Receiver: <strong>{matchedGateway.remittanceDetails.receiverName}</strong> (
                        {matchedGateway.remittanceDetails.receiverCity},{' '}
                        {matchedGateway.remittanceDetails.receiverCountry})
                      </p>
                      {matchedGateway.remittanceDetails.mtcnInstruction && (
                        <p className="text-[#57534E] dark:text-[#B5ABA0]">
                          {matchedGateway.remittanceDetails.mtcnInstruction}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {paymentMessage && (
                <div className="bg-[#F3EFE9] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-4 text-xs flex gap-3">
                  <AlertCircle className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A] shrink-0 mt-0.5" />
                  <p className="text-[#57534E] dark:text-[#B5ABA0]">{paymentMessage}</p>
                </div>
              )}

              <div className="space-y-2 text-sm">
                {createdOrder.line_items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-4">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span className="tabular-nums font-medium">
                      {formatMoney(item.total, createdOrder.currency_symbol, createdOrder.currency)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] flex justify-between font-semibold text-base">
                  <span>Order Total</span>
                  <span className="tabular-nums">
                    {formatMoney(createdOrder.total, createdOrder.currency_symbol, createdOrder.currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeOrderModal}
                  className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md"
                >
                  Continue Shopping
                </button>
                <button
                  type="button"
                  onClick={() => navigate(customer ? '/my-account/orders' : '/track-order')}
                  className="px-6 py-3 border border-[#E6DFD5] dark:border-[#322C26] text-sm font-medium rounded-md"
                >
                  Track Order Status
                </button>
              </div>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="py-12 text-center space-y-4">
              <p className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
                Your shopping bag is empty
              </p>
              <button
                type="button"
                onClick={closeOrderModal}
                className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm rounded-md"
              >
                Browse Products
              </button>
            </div>
          ) : (
            <form onSubmit={handleCheckoutSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Form */}
              <div className="lg:col-span-7 space-y-6">
                {error && (
                  <div className="bg-[#FEF2F2] dark:bg-[#451A1A] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md">
                    {error}
                  </div>
                )}

                <section className="space-y-3.5">
                  <h3 className="font-display text-xl text-[#1C1917] dark:text-[#F5F1EB]">
                    Contact &amp; Delivery Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        First Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        Last Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                      Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={address1}
                      onChange={(e) => setAddress1(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        onBlur={() => void syncShippingRates()}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        State / Region *
                      </label>
                      <input
                        type="text"
                        required
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        onBlur={() => void syncShippingRates()}
                        placeholder="e.g. Lagos, Abuja"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        Postal / ZIP
                      </label>
                      <input
                        type="text"
                        value={postcode}
                        onChange={(e) => setPostcode(e.target.value)}
                        onBlur={() => void syncShippingRates()}
                        placeholder="e.g. 101233"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                        Country
                      </label>
                      <select
                        aria-label="Order country"
                        value={country}
                        onChange={(e) => {
                          const next = e.target.value;
                          setCountry(next);
                          void syncShippingRates(next);
                        }}
                        className={inputClass}
                      >
                        <option value="NG">Nigeria</option>
                        <option value="GB">United Kingdom</option>
                        <option value="US">United States</option>
                        <option value="CA">Canada</option>
                        <option value="CM">Cameroon</option>
                        <option value="GH">Ghana</option>
                        <option value="FR">France</option>
                        <option value="DE">Germany</option>
                        <option value="AE">United Arab Emirates</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                      Delivery Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="Landmark or courier note..."
                      className={inputClass}
                    />
                  </div>
                </section>

                <section className="space-y-3 pt-4 border-t border-[#E6DFD5] dark:border-[#322C26]">
                  <h3 className="font-display text-xl text-[#1C1917] dark:text-[#F5F1EB]">
                    Payment Method
                  </h3>
                  <div className="space-y-2.5">
                    {gateways.map((gw) => (
                      <label
                        key={gw.id}
                        className={`block border rounded-lg p-3.5 cursor-pointer transition-colors ${
                          selectedGateway === gw.id
                            ? 'border-[#1C1917] dark:border-[#F5F1EB] bg-white dark:bg-[#221E1A]'
                            : 'border-[#E6DFD5] dark:border-[#322C26] bg-[#F3EFE9]/40 dark:bg-[#1B1815]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="modal-payment-method"
                            value={gw.id}
                            checked={selectedGateway === gw.id}
                            onChange={() => setSelectedGateway(gw.id)}
                            className="mt-1 accent-[#1C1917] dark:accent-[#C7A07A]"
                          />
                          <div className="space-y-0.5 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-medium text-[#1C1917] dark:text-[#F5F1EB]">
                                {gw.title}
                              </span>
                              {gw.supportedCurrencies && gw.supportedCurrencies.length > 0 && (
                                <span className="text-[11px] text-[#57534E] dark:text-[#B5ABA0]">
                                  {gw.supportedCurrencies.join(' · ')}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[#57534E] dark:text-[#B5ABA0] block">
                              {gw.description}
                            </span>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>
              </div>

              {/* Right Bag & Summary */}
              <aside className="lg:col-span-5 bg-[#F3EFE9]/70 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-5 space-y-4 h-fit">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl text-[#1C1917] dark:text-[#F5F1EB]">
                    Your Bag ({cart.item_count})
                  </h3>
                  {cartSyncing && (
                    <span className="text-[11px] text-[#7C5C3E] dark:text-[#C7A07A]">Syncing...</span>
                  )}
                </div>

                <ul className="divide-y divide-[#E6DFD5] dark:divide-[#322C26] max-h-56 overflow-y-auto pr-1">
                  {cart.items.map((item) => (
                    <li key={item.key} className="py-2.5 flex items-center gap-3 text-xs">
                      <div className="w-12 h-12 rounded-md overflow-hidden bg-white dark:bg-[#221E1A] shrink-0">
                        <SmartImage src={item.image} alt={item.name} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-[#1C1917] dark:text-[#F5F1EB] line-clamp-1">
                          {item.name}
                        </p>
                        <div className="mt-1 inline-flex items-center gap-1.5 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] rounded">
                          <button
                            type="button"
                            onClick={() => void updateCartQuantity(item.key, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="w-6 h-6 flex items-center justify-center"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => void updateCartQuantity(item.key, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="w-6 h-6 flex items-center justify-center"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p className="font-semibold tabular-nums">
                          {formatPrice(item.line_total, cart.currency.code)}
                        </p>
                        <button
                          type="button"
                          onClick={() => void updateCartQuantity(item.key, 0)}
                          aria-label={`Remove ${item.name}`}
                          className="text-[#57534E] dark:text-[#B5ABA0] hover:text-[#991B1B]"
                        >
                          <Trash2 className="w-3.5 h-3.5 ml-auto" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Coupon code"
                    className="flex-1 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-1.5 text-xs text-[#1C1917] dark:text-[#F5F1EB]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!couponCode.trim()) return;
                      try {
                        await applyCoupon(couponCode.trim());
                        setCouponCode('');
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Invalid coupon');
                      }
                    }}
                    className="px-3.5 py-1.5 border border-[#1C1917] dark:border-[#F5F1EB] text-xs font-medium rounded-md"
                  >
                    Apply
                  </button>
                </div>

                {cart.shipping_rates.length > 0 ? (
                  <div className="space-y-1.5 pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0] font-medium">
                        Shipping Method
                      </span>
                      {zoneEstimate && (
                        <span className="text-[#7C5C3E] dark:text-[#C7A07A]">
                          {zoneEstimate.zoneName}
                        </span>
                      )}
                    </div>
                    {cart.shipping_rates.map((rate) => (
                      <label key={rate.rate_id} className="flex justify-between text-xs cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="modal-shipping"
                            checked={rate.selected}
                            onChange={() => void selectShippingRate(rate.rate_id)}
                            className="accent-[#1C1917] dark:accent-[#C7A07A]"
                          />
                          <span>{rate.name}</span>
                        </span>
                        <span className="tabular-nums font-medium">
                          {Number(rate.price) === 0
                            ? 'Free'
                            : formatPrice(rate.price, cart.currency.code)}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : zoneEstimate ? (
                  <div className="pt-2 border-t border-[#E6DFD5] dark:border-[#322C26] text-xs text-[#57534E] dark:text-[#B5ABA0]">
                    Zone: <strong className="text-[#1C1917] dark:text-[#F5F1EB]">{zoneEstimate.zoneName}</strong>{' '}
                    · {shippingConfig?.rules.estimatedDispatchWindow || zoneEstimate.estimatedDispatchWindow}
                  </div>
                ) : null}

                <div className="space-y-1.5 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] text-xs">
                  <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatPrice(cart.totals.subtotal, cart.currency.code)}</span>
                  </div>
                  <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
                    <span>Shipping</span>
                    <span className="tabular-nums">{formatPrice(cart.totals.shipping_total, cart.currency.code)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-sm text-[#1C1917] dark:text-[#F5F1EB] pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                    <span>Total</span>
                    <span className="tabular-nums">{formatPrice(cart.totals.total, cart.currency.code)}</span>
                  </div>
                </div>

                {currency.code !== cart.currency.code && (
                  <div className="flex items-start gap-2 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md p-2.5 text-[11px] text-[#57534E] dark:text-[#B5ABA0]">
                    <Info className="w-3.5 h-3.5 text-[#7C5C3E] dark:text-[#C7A07A] shrink-0 mt-0.5" />
                    <span>
                      Displayed in {currency.code}. Settles in{' '}
                      <strong className="tabular-nums text-[#1C1917] dark:text-[#F5F1EB]">
                        {formatMoney(cart.totals.total, cart.currency.symbol, cart.currency.code)}
                      </strong>
                      .
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || cartSyncing}
                  className="w-full py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? 'Placing Order...' : 'Place Order'}</span>
                </button>
              </aside>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
