import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { formatMoney, formatOrderStatus } from '../lib/format';
import { applyPageSeo } from '../lib/seo';
import type { OrderRecord, PaymentGatewayInfo, ShippingCalculationResult } from '../types/commerce';

export function CheckoutPage({ verifyMode = false }: { verifyMode?: boolean }) {
  const {
    cart,
    customer,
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

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address1, setAddress1] = useState('');
  const [address2, setAddress2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postcode, setPostcode] = useState('');
  const [country, setCountry] = useState('NG');
  const [shipDifferent, setShipDifferent] = useState(false);
  const [shipAddress1, setShipAddress1] = useState('');
  const [shipCity, setShipCity] = useState('');
  const [shipState, setShipState] = useState('');
  const [customerNote, setCustomerNote] = useState('');

  const [zoneEstimate, setZoneEstimate] = useState<ShippingCalculationResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);

  const [verifyState, setVerifyState] = useState<{
    loading: boolean;
    verified?: boolean;
    message?: string;
  }>({ loading: verifyMode });

  useEffect(() => {
    applyPageSeo({
      title: verifyMode ? 'Payment Verification – Kira Secret Skincare' : 'Checkout – Kira Secret Skincare',
      description: 'Complete your order securely with Kira Secret Skincare.',
      canonicalPath: verifyMode ? '/checkout/verify' : '/checkout',
      noIndex: true,
    });
  }, [verifyMode]);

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

  useEffect(() => {
    apiRequest<{ gateways: PaymentGatewayInfo[] }>('/api/payment/gateways')
      .then((res) => {
        const list = res.gateways || [];
        setGateways(list);
        const preferred =
          list.find((g) => g.isDefault) ||
          list.find((g) => g.configured) ||
          list[0];
        if (preferred?.id) {
          setSelectedGateway(preferred.id);
        }
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (verifyMode || !cart.items.length) return;
    const targetState = shipDifferent ? shipState || stateName : stateName;
    apiRequest<ShippingCalculationResult>('/api/shipping/calculate', {
      method: 'POST',
      body: {
        country: country || 'NG',
        state: targetState,
        subtotalNgn: Number(cart.totals.subtotal || 0),
      },
    })
      .then((res) => setZoneEstimate(res))
      .catch(() => null);
  }, [verifyMode, cart.items.length, cart.totals.subtotal, country, stateName, shipState, shipDifferent]);

  const syncShippingRates = async () => {
    const targetCountry = country || 'NG';
    const targetState = shipDifferent ? shipState || stateName : stateName;
    const targetCity = shipDifferent ? shipCity || city : city;
    if (!targetState.trim() && !targetCity.trim() && !postcode.trim()) return;
    await updateCartShippingAddress({
      country: targetCountry,
      state: targetState,
      city: targetCity,
      postcode,
      address_1: shipDifferent ? shipAddress1 || address1 : address1,
    }).catch(() => null);
  };

  useEffect(() => {
    if (!verifyMode) return;
    const params = new URLSearchParams(window.location.search);
    const orderId = Number(params.get('orderId') || 0);
    const orderReference = params.get('orderReference') || params.get('reference') || '';

    if (!orderId || !orderReference) {
      setVerifyState({
        loading: false,
        verified: false,
        message: 'Missing order verification reference. Orders are never marked paid without server verification.',
      });
      return;
    }

    apiRequest<{ verified: boolean; status: string; message: string }>('/api/payment/nomba/verify', {
      method: 'POST',
      body: { orderId, orderReference },
    })
      .then((res) => {
        setVerifyState({
          loading: false,
          verified: res.verified,
          message: res.message,
        });
      })
      .catch((err) => {
        setVerifyState({
          loading: false,
          verified: false,
          message: err instanceof Error ? err.message : 'Unable to verify payment.',
        });
      });
  }, [verifyMode]);

  if (verifyMode) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        {verifyState.loading ? (
          <p className="text-sm text-[#57534E] dark:text-[#B5ABA0]">
            Verifying transaction status with Nomba...
          </p>
        ) : (
          <>
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F3EFE9] dark:bg-[#1B1815] text-[#1C1917] dark:text-[#F5F1EB]">
              {verifyState.verified ? (
                <CheckCircle2 className="w-6 h-6 text-[#166534] dark:text-[#86EFAC]" />
              ) : (
                <AlertCircle className="w-6 h-6 text-[#991B1B] dark:text-[#FCA5A5]" />
              )}
            </div>
            <h1 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">
              {verifyState.verified ? 'Payment Confirmed' : 'Payment Verification Pending'}
            </h1>
            <p className="text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
              {verifyState.message}
            </p>
            <div className="pt-4 flex justify-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/my-account/orders')}
                className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm rounded-md"
              >
                View Orders
              </button>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="px-6 py-3 border border-[#E6DFD5] dark:border-[#322C26] text-sm rounded-md text-[#1C1917] dark:text-[#F5F1EB]"
              >
                Continue Shopping
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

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
          shipping: shipDifferent
            ? {
                first_name: firstName,
                last_name: lastName,
                address_1: shipAddress1 || address1,
                city: shipCity || city,
                state: shipState || stateName,
                postcode,
                country,
              }
            : undefined,
          shipToDifferentAddress: shipDifferent,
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

  if (createdOrder) {
    const matchedGateway = gateways.find((g) => g.id === createdOrder.payment_method);
    return (
      <div className="max-w-2xl mx-auto px-4 py-14 space-y-6">
        <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-5">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">
                Order Confirmed
              </p>
              <h1 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB] tabular-nums">
                Order #{createdOrder.number}
              </h1>
            </div>
            <span className="text-xs font-medium text-[#7C5C3E] dark:text-[#C7A07A]">
              {formatOrderStatus(createdOrder.status)}
            </span>
          </div>

          {matchedGateway && (
            <div className="bg-[#F3EFE9]/70 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-5 text-xs text-[#1C1917] dark:text-[#F5F1EB] leading-relaxed space-y-3">
              <div>
                <p className="font-semibold text-sm">Payment Method: {matchedGateway.title}</p>
                {(matchedGateway.instructions || matchedGateway.description) && (
                  <p className="text-[#57534E] dark:text-[#B5ABA0] mt-1">
                    {matchedGateway.instructions || matchedGateway.description}
                  </p>
                )}
              </div>

              {matchedGateway.bankAccounts && matchedGateway.bankAccounts.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                  <p className="font-semibold uppercase tracking-wider text-[11px] text-[#7C5C3E] dark:text-[#C7A07A]">
                    Bank Transfer Details
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                            className="underline text-[#7C5C3E] dark:text-[#C7A07A] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
                          >
                            Copy
                          </button>
                        </div>
                        {acct.routingOrSwift && (
                          <p className="text-[11px] text-[#57534E] dark:text-[#B5ABA0]">
                            SWIFT / Sort: {acct.routingOrSwift}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {matchedGateway.remittanceDetails && (
                <div className="space-y-1.5 pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                  <p className="font-semibold uppercase tracking-wider text-[11px] text-[#7C5C3E] dark:text-[#C7A07A]">
                    Western Union Receiver Details
                  </p>
                  <p>
                    Receiver: <strong>{matchedGateway.remittanceDetails.receiverName}</strong>
                  </p>
                  <p>
                    Destination:{' '}
                    <strong>
                      {matchedGateway.remittanceDetails.receiverCity},{' '}
                      {matchedGateway.remittanceDetails.receiverCountry}
                    </strong>{' '}
                    ({matchedGateway.remittanceDetails.payoutCurrency})
                  </p>
                  {matchedGateway.remittanceDetails.mtcnInstruction && (
                    <p className="text-[#57534E] dark:text-[#B5ABA0]">
                      {matchedGateway.remittanceDetails.mtcnInstruction}
                    </p>
                  )}
                </div>
              )}

              <p className="text-[#57534E] dark:text-[#B5ABA0]">
                Reference your order number <strong>#{createdOrder.number}</strong> when completing payment or contacting concierge support.
              </p>
            </div>
          )}

          {paymentMessage && (
            <div className="bg-[#F3EFE9] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-4 text-xs text-[#1C1917] dark:text-[#F5F1EB] leading-relaxed flex gap-3">
              <AlertCircle className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Online Payment Pending</p>
                <p className="mt-1 text-[#57534E] dark:text-[#B5ABA0]">{paymentMessage}</p>
                <p className="mt-1 text-[#57534E] dark:text-[#B5ABA0]">
                  Your order has been saved with status <strong>{formatOrderStatus(createdOrder.status)}</strong>.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2 text-sm">
            {createdOrder.line_items.map((item) => (
              <div key={item.id} className="flex justify-between gap-4">
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="tabular-nums font-medium shrink-0">
                  {formatMoney(item.total, createdOrder.currency_symbol, createdOrder.currency)}
                </span>
              </div>
            ))}
            {Number(createdOrder.shipping_total) > 0 && (
              <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0] pt-2 border-t border-[#E6DFD5]/60 dark:border-[#322C26]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {formatMoney(createdOrder.shipping_total, createdOrder.currency_symbol, createdOrder.currency)}
                </span>
              </div>
            )}
            <div className="pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] flex justify-between font-semibold text-base">
              <span>Order Total</span>
              <span className="tabular-nums">
                {formatMoney(createdOrder.total, createdOrder.currency_symbol, createdOrder.currency)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] text-xs text-[#57534E] dark:text-[#B5ABA0]">
            <div>
              <p className="uppercase tracking-wider font-semibold text-[#1C1917] dark:text-[#F5F1EB] mb-1">
                Billing
              </p>
              <p>
                {createdOrder.billing.first_name} {createdOrder.billing.last_name}
              </p>
              <p>{createdOrder.billing.email}</p>
              <p>{createdOrder.billing.phone}</p>
            </div>
            <div>
              <p className="uppercase tracking-wider font-semibold text-[#1C1917] dark:text-[#F5F1EB] mb-1">
                Delivery
              </p>
              <p>{createdOrder.shipping.address_1}</p>
              <p>
                {createdOrder.shipping.city}, {createdOrder.shipping.state}
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md"
            >
              Continue Shopping
            </button>
            <button
              type="button"
              onClick={() => navigate(customer ? '/my-account/orders' : '/track-order')}
              className="px-6 py-3 border border-[#E6DFD5] dark:border-[#322C26] text-sm font-medium rounded-md hover:border-[#1C1917] dark:hover:border-[#F5F1EB]"
            >
              Track Order Status
            </button>
          </div>
        </div>
      </div>
    );
  }

  const inputClass =
    'w-full bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-[#E6DFD5] dark:border-[#322C26] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Checkout</h1>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#B5ABA0]">
            {customer
              ? `Signed in as ${customer.first_name} ${customer.last_name} (${customer.email})`
              : 'Checking out as guest · Have an account? '}
            {!customer && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="underline text-[#1C1917] dark:text-[#F5F1EB]"
              >
                Sign in
              </button>
            )}
          </p>
        </div>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
            Your shopping bag is empty
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm rounded-md"
          >
            Browse Skincare
          </button>
        </div>
      ) : (
        <form onSubmit={handleCheckoutSubmit} className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-8">
            {error && (
              <div className="bg-[#FEF2F2] dark:bg-[#451A1A] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] text-sm p-4 rounded-md">
                {error}
              </div>
            )}

            <section className="space-y-4">
              <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
                Contact &amp; Billing Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                  Apartment, Suite, or Landmark (Optional)
                </label>
                <input
                  type="text"
                  value={address2}
                  onChange={(e) => setAddress2(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    onBlur={syncShippingRates}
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
                    onBlur={syncShippingRates}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Postal / ZIP Code
                  </label>
                  <input
                    type="text"
                    value={postcode}
                    onChange={(e) => setPostcode(e.target.value)}
                    onBlur={syncShippingRates}
                    placeholder="e.g. 101233 or SW1A 1AA"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Country
                  </label>
                  <select
                    aria-label="Country"
                    value={country}
                    onChange={(e) => {
                      const nextCountry = e.target.value;
                      setCountry(nextCountry);
                      updateCartShippingAddress({
                        country: nextCountry,
                        state: shipDifferent ? shipState || stateName : stateName,
                        city: shipDifferent ? shipCity || city : city,
                        postcode,
                      }).catch(() => null);
                    }}
                    className={inputClass}
                  >
                    <option value="NG">Nigeria</option>
                    <option value="GB">United Kingdom</option>
                    <option value="CM">Cameroon</option>
                    <option value="US">United States</option>
                    <option value="CA">Canada</option>
                    <option value="GH">Ghana</option>
                    <option value="FR">France</option>
                    <option value="DE">Germany</option>
                    <option value="AE">United Arab Emirates</option>
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#1C1917] dark:text-[#F5F1EB] pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shipDifferent}
                  onChange={(e) => setShipDifferent(e.target.checked)}
                  className="accent-[#1C1917] dark:accent-[#C7A07A]"
                />
                <span>Deliver to a different shipping address</span>
              </label>

              {shipDifferent && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <input
                    type="text"
                    value={shipAddress1}
                    onChange={(e) => setShipAddress1(e.target.value)}
                    placeholder="Shipping street address"
                    className={`sm:col-span-3 ${inputClass}`}
                  />
                  <input
                    type="text"
                    value={shipCity}
                    onChange={(e) => setShipCity(e.target.value)}
                    placeholder="Shipping city"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={shipState}
                    onChange={(e) => setShipState(e.target.value)}
                    placeholder="Shipping state"
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                  Delivery Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Instructions for the courier..."
                  className={inputClass}
                />
              </div>
            </section>

            {/* Payment Gateways */}
            <section className="space-y-4 pt-6 border-t border-[#E6DFD5] dark:border-[#322C26]">
              <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Payment Method</h2>
              <div className="space-y-3">
                {gateways.map((gw) => (
                  <label
                    key={gw.id}
                    className={`block border rounded-lg p-4 cursor-pointer transition-colors ${
                      selectedGateway === gw.id
                        ? 'border-[#1C1917] dark:border-[#F5F1EB] bg-white dark:bg-[#221E1A]'
                        : 'border-[#E6DFD5] dark:border-[#322C26] bg-[#F3EFE9]/40 dark:bg-[#1B1815]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="payment-method"
                        value={gw.id}
                        checked={selectedGateway === gw.id}
                        onChange={() => setSelectedGateway(gw.id)}
                        className="mt-1 accent-[#1C1917] dark:accent-[#C7A07A]"
                      />
                      <div className="space-y-1 flex-1">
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
                        {selectedGateway === gw.id && gw.instructions && (
                          <span className="text-xs text-[#7C5C3E] dark:text-[#C7A07A] block pt-1">
                            {gw.instructions}
                          </span>
                        )}
                        {gw.configurationNotes && (
                          <span className="text-xs text-[#7C5C3E] dark:text-[#C7A07A] block">
                            {gw.configurationNotes}
                          </span>
                        )}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          </div>

          {/* Right: Order Summary */}
          <aside className="lg:col-span-5 bg-[#F3EFE9]/70 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 space-y-5 h-fit lg:sticky lg:top-24">
            <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Order Summary</h2>

            <ul className="divide-y divide-[#E6DFD5] dark:divide-[#322C26] text-sm">
              {cart.items.map((item) => (
                <li key={item.key} className="py-3 flex justify-between gap-4">
                  <div>
                    <p className="font-medium text-[#1C1917] dark:text-[#F5F1EB]">
                      {item.name} × {item.quantity}
                    </p>
                    {item.variation.length > 0 && (
                      <p className="text-xs text-[#57534E] dark:text-[#B5ABA0]">
                        {item.variation.map((v) => v.value).join(' · ')}
                      </p>
                    )}
                  </div>
                  <span className="tabular-nums font-medium shrink-0">
                    {formatPrice(item.line_total, cart.currency.code)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Coupon code"
                className="flex-1 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]"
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
                className="px-4 py-2 border border-[#1C1917] dark:border-[#F5F1EB] text-[#1C1917] dark:text-[#F5F1EB] text-xs font-medium rounded-md"
              >
                Apply
              </button>
            </div>

            {cart.shipping_rates.length > 0 ? (
              <div className="space-y-2 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0]">
                    Shipping Method
                  </p>
                  {zoneEstimate && (
                    <span className="text-[11px] text-[#7C5C3E] dark:text-[#C7A07A]">
                      {zoneEstimate.zoneName}
                    </span>
                  )}
                </div>
                {cart.shipping_rates.map((rate) => (
                  <label key={rate.rate_id} className="flex justify-between text-xs cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="checkout-shipping"
                        checked={rate.selected}
                        onChange={() => selectShippingRate(rate.rate_id)}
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
              <div className="space-y-2 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <p className="text-xs font-medium uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0]">
                  Delivery Zone · {zoneEstimate.zoneName}
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#B5ABA0]">
                  Estimated dispatch: {zoneEstimate.estimatedDispatchWindow}
                </p>
              </div>
            ) : null}

            {shippingConfig?.rules.packagingNote && (
              <p className="text-xs text-[#57534E] dark:text-[#B5ABA0] pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                {shippingConfig.rules.packagingNote}
              </p>
            )}

            <div className="space-y-1.5 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] text-sm">
              <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatPrice(cart.totals.subtotal, cart.currency.code)}</span>
              </div>
              {Number(cart.totals.discount_total) > 0 && (
                <div className="flex justify-between text-[#7C5C3E] dark:text-[#C7A07A]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -{formatPrice(cart.totals.discount_total, cart.currency.code)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {formatPrice(cart.totals.shipping_total, cart.currency.code)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#1C1917] dark:text-[#F5F1EB] pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <span>Total</span>
                <span className="tabular-nums">{formatPrice(cart.totals.total, cart.currency.code)}</span>
              </div>
            </div>

            {currency.code !== cart.currency.code && (
              <div className="flex items-start gap-2.5 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md p-3 text-xs text-[#57534E] dark:text-[#B5ABA0]">
                <Info className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A] shrink-0 mt-0.5" />
                <p>
                  Amounts are displayed in <strong>{currency.code}</strong> using current FX rates. Orders settle in base store currency{' '}
                  <strong className="tabular-nums text-[#1C1917] dark:text-[#F5F1EB]">
                    {formatMoney(cart.totals.total, cart.currency.symbol, cart.currency.code)}
                  </strong>
                  .
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Creating Order...' : 'Place Order'}</span>
            </button>
          </aside>
        </form>
      )}
    </div>
  );
}
