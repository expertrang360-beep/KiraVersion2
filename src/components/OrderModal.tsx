import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock, Minus, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { cachedApiFetch } from '../lib/clientCache';
import { formatMoney, formatOrderStatus } from '../lib/format';
import type {
  CurrencyCode,
  OrderRecord,
  PaymentGatewayInfo,
  ShippingDestination,
} from '../types/commerce';
import {
  BankTransferDetailsCard,
  isAllowedNombaUrl,
  matchGatewayForMethod,
  setPendingNombaSession,
} from './payment/OrderPaymentPanels';
import {
  OrderShippingSummary,
  ShippingAddressForm,
  ShippingMethodSelector,
  ShippingRateSummary,
} from './shipping';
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
    shippingLoading,
    shippingError,
    shippingUnavailableReason,
    customer,
    updateCartQuantity,
    calculateShippingRates,
    updateShippingAddress,
    selectShippingMethod,
    applyCoupon,
    refreshCart,
    navigate,
    showToast,
    currency,
    currencies,
    setCurrencyCode,
    formatPrice,
  } = useStore();

  const [gateways, setGateways] = useState<PaymentGatewayInfo[]>([]);
  const [selectedGateway, setSelectedGateway] = useState('bacs');
  const [couponCode, setCouponCode] = useState('');

  const [firstName, setFirstName] = useState(() => readCheckoutDraft().firstName || '');
  const [lastName, setLastName] = useState(() => readCheckoutDraft().lastName || '');
  const [email, setEmail] = useState(() => readCheckoutDraft().email || '');
  const [phone, setPhone] = useState(() => readCheckoutDraft().phone || '');
  const [destination, setDestination] = useState<ShippingDestination>(() => {
    const draft = readCheckoutDraft();
    return {
      address_1: draft.address1 || '',
      address_2: draft.address2 || '',
      city: draft.city || '',
      state: draft.stateName || '',
      postcode: draft.postcode || '',
      country: draft.country || 'NG',
    };
  });
  const [customerNote, setCustomerNote] = useState(() => readCheckoutDraft().customerNote || '');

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
      'payment:gateways:v3',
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
          setSelectedGateway((prev) =>
            list.some((g) => g.id === prev) ? prev : preferred.id
          );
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
      setDestination((prev) => ({
        address_1: prev.address_1 || customer.shipping?.address_1 || customer.billing.address_1 || '',
        address_2: prev.address_2 || customer.shipping?.address_2 || customer.billing.address_2 || '',
        city: prev.city || customer.shipping?.city || customer.billing.city || '',
        state: prev.state || customer.shipping?.state || customer.billing.state || '',
        postcode: prev.postcode || customer.shipping?.postcode || customer.billing.postcode || '',
        country: prev.country || customer.shipping?.country || customer.billing.country || 'NG',
      }));
    }
  }, [customer]);

  // Hydrate shipping from WooCommerce cart session when modal opens
  useEffect(() => {
    if (!orderModalOpen || !cart.items.length || cart.needs_shipping === false) return;
    if (cart.has_calculated_shipping) return;
    if (destination.country && (destination.state || destination.city || destination.country !== 'NG')) {
      void updateShippingAddress({ shipping: destination }).catch(() => null);
    } else {
      void calculateShippingRates();
    }
  }, [orderModalOpen, cart.items.length, cart.needs_shipping, cart.has_calculated_shipping]);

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
          address1: destination.address_1 || '',
          address2: destination.address_2 || '',
          city: destination.city || '',
          stateName: destination.state || '',
          postcode: destination.postcode || '',
          country: destination.country || 'NG',
          customerNote,
        } satisfies CheckoutDraft)
      );
    } catch {
      // ignore storage errors
    }
  }, [orderModalOpen, firstName, lastName, email, phone, destination, customerNote]);

  if (!orderModalOpen) return null;

  const needsShipping = cart.needs_shipping !== false;
  const hasValidShipping =
    !needsShipping ||
    (Boolean(cart.has_calculated_shipping) &&
      cart.shipping_rates.length > 0 &&
      Boolean(cart.selected_shipping_rate));

  const syncShippingDestination = async (next: ShippingDestination) => {
    try {
      await updateShippingAddress({
        billing: {
          first_name: firstName,
          last_name: lastName,
          email,
          phone,
          ...next,
        },
        shipping: {
          first_name: firstName,
          last_name: lastName,
          ...next,
        },
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to calculate shipping rates');
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPaymentMessage(null);

    if (needsShipping && !hasValidShipping) {
      setError(
        shippingUnavailableReason ||
          'Please update your delivery address and select an available shipping method.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const res = await apiRequest<{
        order: OrderRecord;
        receiptKey?: string;
        nombaCheckoutLink?: string;
      }>('/api/checkout', {
        method: 'POST',
        timeoutMs: 55000,
        body: {
          billing: {
            first_name: firstName,
            last_name: lastName,
            email,
            phone,
            address_1: destination.address_1 || '',
            address_2: destination.address_2 || '',
            city: destination.city || '',
            state: destination.state || '',
            postcode: destination.postcode || '',
            country: destination.country || 'NG',
          },
          shipToDifferentAddress: false,
          customerNote,
          paymentMethod: selectedGateway,
          selectedShippingRateId: cart.selected_shipping_rate || undefined,
          currency: currency.code,
        },
      });

      await refreshCart();

      if (selectedGateway.toLowerCase().includes('nomba')) {
        const keyToken = res.receiptKey || res.order.order_key || '';
        const safeUrl = res.nombaCheckoutLink ? isAllowedNombaUrl(res.nombaCheckoutLink) : null;
        if (safeUrl) {
          setPendingNombaSession(res.order.id, {
            checkoutLink: safeUrl,
            orderReference: `WOO-${res.order.id}`,
            paymentSource: 'woocommerce-nomba-gateway',
          });
          closeOrderModal();
          window.location.assign(safeUrl);
          return;
        }
        const params = new URLSearchParams();
        if (keyToken) params.set('key', keyToken);
        params.set('autoPay', '1');
        closeOrderModal();
        navigate(`/checkout/order-pay/${res.order.id}?${params.toString()}`);
        return;
      }

      setCreatedOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  const matchedGateway = createdOrder
    ? matchGatewayForMethod(gateways, createdOrder.payment_method)
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5">
      <div
        aria-hidden="true"
        onClick={closeOrderModal}
        className="fixed inset-0 bg-[#172337]/55 dark:bg-black/75 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={createdOrder ? `Order #${createdOrder.number}` : 'Express Order Checkout'}
        className="relative w-full max-w-5xl max-h-[92vh] bg-[#FFFFFF] dark:bg-[#0B111D] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between gap-4 bg-white/75 dark:bg-[#131C2E]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#2370F4] dark:text-[#60A5FA]">
              {createdOrder ? 'Order Confirmation' : 'Express Order Checkout'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#172337] dark:text-[#F8FAFC]">
              {createdOrder ? `Order #${createdOrder.number}` : 'Complete Your Order'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {!createdOrder && (
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="hidden sm:inline-block text-xs underline text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                Full checkout page
              </button>
            )}
            <button
              type="button"
              onClick={closeOrderModal}
              aria-label="Close order modal"
              className="p-2 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC] rounded-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7">
          {createdOrder ? (
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-4">
                <div className="flex items-center gap-2.5 text-[#166534] dark:text-[#86EFAC]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-medium">Your order has been placed successfully.</span>
                </div>
                <span className="text-xs font-medium text-[#2370F4] dark:text-[#60A5FA]">
                  {formatOrderStatus(createdOrder.status)}
                </span>
              </div>

              {matchedGateway && (
                <BankTransferDetailsCard
                  order={createdOrder}
                  gateway={matchedGateway}
                  onCopy={showToast}
                />
              )}

              {paymentMessage && (
                <div className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 text-xs flex gap-3">
                  <AlertCircle className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                  <p className="text-[#526075] dark:text-[#94A3B8]">{paymentMessage}</p>
                </div>
              )}

              <OrderShippingSummary order={createdOrder} />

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
                <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] flex justify-between font-semibold text-base">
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
                  className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md"
                >
                  Continue Shopping
                </button>
                <button
                  type="button"
                  onClick={() => navigate(customer ? '/my-account/orders' : '/track-order')}
                  className="px-6 py-3 border border-[#E2E8F0] dark:border-[#25344D] text-sm font-medium rounded-md"
                >
                  Track Order Status
                </button>
              </div>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="py-12 text-center space-y-4">
              <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                Your shopping bag is empty
              </p>
              <button
                type="button"
                onClick={closeOrderModal}
                className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md"
              >
                Browse Products
              </button>
            </div>
          ) : (
            <form onSubmit={handleCheckoutSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Form */}
              <div className="lg:col-span-7 space-y-6">
                {error && (
                  <div
                    role="alert"
                    className="bg-[#FEF2F2] dark:bg-[#451A1A] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md"
                  >
                    {error}
                  </div>
                )}

                <section className="space-y-3.5">
                  <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                    Contact &amp; Delivery Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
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
                      <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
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
                      <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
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
                      <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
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

                  <ShippingAddressForm
                    embeddedInForm
                    requireStreet
                    idPrefix="modal-shipping"
                    value={destination}
                    onChange={setDestination}
                    onSubmit={(next) => void syncShippingDestination(next)}
                    loading={shippingLoading}
                    submitLabel="Update Delivery Address"
                  />

                  <div>
                    <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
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

                <section className="space-y-3 pt-4 border-t border-[#E2E8F0] dark:border-[#25344D]">
                  <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                    Payment Method
                  </h3>
                  <div className="space-y-2.5">
                    {gateways.map((gw) => (
                      <label
                        key={gw.id}
                        className={`block border rounded-lg p-3.5 cursor-pointer transition-colors ${
                          selectedGateway === gw.id
                            ? 'border-[#172337] dark:border-[#F8FAFC] bg-white dark:bg-[#172337]'
                            : 'border-[#E2E8F0] dark:border-[#25344D] bg-[#F4F7FC]/40 dark:bg-[#131C2E]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="modal-payment-method"
                            value={gw.id}
                            checked={selectedGateway === gw.id}
                            onChange={() => setSelectedGateway(gw.id)}
                            className="mt-1 accent-[#172337] dark:accent-[#60A5FA]"
                          />
                          <div className="space-y-0.5 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC]">
                                {gw.title}
                              </span>
                              {gw.supportedCurrencies && gw.supportedCurrencies.length > 0 && (
                                <span className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
                                  {gw.supportedCurrencies.join(' · ')}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[#526075] dark:text-[#94A3B8] block">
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
              <aside className="lg:col-span-5 bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-4 h-fit">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
                    Your Bag ({cart.item_count})
                  </h3>
                  {cartSyncing && (
                    <span className="text-[11px] text-[#2370F4] dark:text-[#60A5FA]">Syncing...</span>
                  )}
                </div>

                <ul className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] max-h-48 overflow-y-auto pr-1">
                  {cart.items.map((item) => (
                    <li key={item.key} className="py-2.5 flex items-center gap-3 text-xs">
                      <div className="w-12 h-12 rounded-md overflow-hidden bg-white dark:bg-[#172337] shrink-0">
                        <SmartImage src={item.image} alt={item.name} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-[#172337] dark:text-[#F8FAFC] line-clamp-1">
                          {item.name}
                        </p>
                        <div className="mt-1 inline-flex items-center gap-1.5 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded">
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
                          className="text-[#526075] dark:text-[#94A3B8] hover:text-[#991B1B]"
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
                    className="flex-1 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-1.5 text-xs text-[#172337] dark:text-[#F8FAFC]"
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
                    className="px-3.5 py-1.5 border border-[#172337] dark:border-[#F8FAFC] text-xs font-medium rounded-md"
                  >
                    Apply
                  </button>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#25344D]">
                  <p className="text-[11px] uppercase tracking-wide text-[#526075] dark:text-[#94A3B8] font-medium">
                    Shipping Method
                  </p>
                  <ShippingMethodSelector
                    cart={cart}
                    loading={shippingLoading}
                    error={shippingError}
                    unavailableReason={shippingUnavailableReason}
                    inputNamePrefix="modal-shipping-method"
                    onSelect={(rateId, packageId) => void selectShippingMethod(rateId, packageId)}
                    onRetry={() => void syncShippingDestination(destination)}
                  />
                </div>

                <ShippingRateSummary cart={cart} shippingLoading={shippingLoading} />

                <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md p-3 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="modal-settlement-currency"
                      className="font-medium text-[#172337] dark:text-[#F8FAFC]"
                    >
                      Settlement Currency
                    </label>
                    <select
                      id="modal-settlement-currency"
                      value={currency.code}
                      onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                      className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded px-2 py-1 text-[11px] font-medium text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
                    >
                      {currencies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-start gap-2 text-[#526075] dark:text-[#94A3B8]">
                    <Info className="w-3.5 h-3.5 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                    <span>
                      Settles in <strong className="text-[#172337] dark:text-[#F8FAFC]">{currency.code}</strong>:{' '}
                      <strong className="tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                        {formatPrice(cart.totals.total, cart.currency.code)}
                      </strong>
                    </span>
                  </div>
                </div>

                {needsShipping && !hasValidShipping && !shippingLoading && (
                  <p className="text-[11px] text-[#2370F4] dark:text-[#60A5FA]">
                    Update your delivery address and select a shipping method to place order.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || cartSyncing || shippingLoading || (needsShipping && !hasValidShipping)}
                  className="w-full py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
