import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2, Truck } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { applyPageSeo } from '../lib/seo';
import type { ShippingCalculationResult } from '../types/commerce';

export function CartPage() {
  const {
    cart,
    updateCartQuantity,
    applyCoupon,
    removeCoupon,
    selectShippingRate,
    updateCartShippingAddress,
    navigate,
    openProductModal,
    openOrderModal,
    showToast,
    formatPrice,
    shippingConfig,
  } = useStore();
  const [couponCode, setCouponCode] = useState('');
  const [shipCountry, setShipCountry] = useState('NG');
  const [shipState, setShipState] = useState('Lagos');
  const [estimatingShipping, setEstimatingShipping] = useState(false);
  const [shippingPreview, setShippingPreview] = useState<ShippingCalculationResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    applyPageSeo({
      title: 'Shopping Bag – Kira Secret Skincare',
      description: 'Review your Kira Secret Skincare shopping bag, apply coupons, and proceed to checkout.',
      canonicalPath: '/cart',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (!cart.items.length) return;
    apiRequest<ShippingCalculationResult>('/api/shipping/calculate', {
      method: 'POST',
      body: {
        country: shipCountry,
        state: shipState,
        subtotalNgn: Number(cart.totals.subtotal || 0),
      },
    })
      .then((res) => setShippingPreview(res))
      .catch(() => null);
  }, [cart.items.length, cart.totals.subtotal, shipCountry, shipState]);

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setBusy(true);
    try {
      await applyCoupon(couponCode.trim());
      setCouponCode('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to apply coupon');
    } finally {
      setBusy(false);
    }
  };

  const handleEstimateShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    setEstimatingShipping(true);
    try {
      const [calcRes] = await Promise.all([
        apiRequest<ShippingCalculationResult>('/api/shipping/calculate', {
          method: 'POST',
          body: {
            country: shipCountry,
            state: shipState,
            subtotalNgn: Number(cart.totals.subtotal || 0),
          },
        }),
        updateCartShippingAddress({ country: shipCountry, state: shipState }).catch(() => null),
      ]);
      setShippingPreview(calcRes);
      showToast(`Delivery rates updated for ${calcRes.zoneName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to estimate shipping');
    } finally {
      setEstimatingShipping(false);
    }
  };

  const freeEnabled = Boolean(shippingConfig?.rules.freeShippingEnabled);
  const freeThresholdNgn = shippingConfig?.rules.freeShippingThresholdNgn || 75000;
  const subtotalNum = Number(cart.totals.subtotal || 0);
  const remainingNgn = Math.max(0, freeThresholdNgn - subtotalNum);
  const progressPct = freeThresholdNgn > 0 ? Math.min(100, (subtotalNum / freeThresholdNgn) * 100) : 100;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-[#E6DFD5] dark:border-[#322C26] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Shopping Bag</h1>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#B5ABA0] tabular-nums">
            {cart.item_count} {cart.item_count === 1 ? 'item' : 'items'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/shipping-delivery')}
          className="text-xs underline text-[#7C5C3E] dark:text-[#C7A07A] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
        >
          Delivery Zones &amp; Policy
        </button>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
            Your shopping bag is currently empty
          </p>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0]">
            Discover our botanical serums, barrier creams, and cleansers.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-6 px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md"
          >
            Continue Shopping
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-8 space-y-4">
            {freeEnabled && (
              <div className="bg-[#F3EFE9]/70 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]">
                  <Truck className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A] shrink-0" />
                  {remainingNgn > 0 ? (
                    <p>
                      Add{' '}
                      <span className="font-semibold tabular-nums">
                        {formatPrice(remainingNgn, 'NGN')}
                      </span>{' '}
                      more to qualify for complimentary domestic standard shipping (threshold{' '}
                      <span className="tabular-nums">{formatPrice(freeThresholdNgn, 'NGN')}</span>).
                    </p>
                  ) : (
                    <p className="font-medium text-[#166534] dark:text-[#86EFAC]">
                      Your bag qualifies for complimentary domestic standard shipping.
                    </p>
                  )}
                </div>
                <div className="h-1.5 w-full bg-[#E6DFD5] dark:bg-[#322C26] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#7C5C3E] dark:bg-[#C7A07A] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="divide-y divide-[#E6DFD5] dark:divide-[#322C26]">
              {cart.items.map((item) => (
                <div key={item.key} className="py-6 flex gap-5">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-lg overflow-hidden bg-[#F3EFE9] dark:bg-[#1B1815] shrink-0">
                    <SmartImage src={item.image} alt={item.name} />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <a
                          href={`/product/${item.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            openProductModal(item.slug);
                          }}
                          className="text-base font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                        >
                          {item.name}
                        </a>
                        {item.variation.length > 0 && (
                          <p className="mt-1 text-xs text-[#57534E] dark:text-[#B5ABA0]">
                            {item.variation.map((v) => `${v.attribute}: ${v.value}`).join(' · ')}
                          </p>
                        )}
                        {item.sku && (
                          <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums">
                            SKU: {item.sku}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.key, 0)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#57534E] dark:text-[#B5ABA0] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] rounded-md">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-9 h-9 flex items-center justify-center text-[#1C1917] dark:text-[#F5F1EB]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-medium tabular-nums text-[#1C1917] dark:text-[#F5F1EB]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-9 h-9 flex items-center justify-center text-[#1C1917] dark:text-[#F5F1EB]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-base font-semibold text-[#1C1917] dark:text-[#F5F1EB] tabular-nums">
                        {formatPrice(item.line_total, cart.currency.code)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="lg:col-span-4 bg-[#F3EFE9]/70 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 space-y-5">
            <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Order Summary</h2>

            <form onSubmit={handleCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Coupon code"
                className="flex-1 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 border border-[#1C1917] dark:border-[#F5F1EB] text-[#1C1917] dark:text-[#F5F1EB] text-xs font-medium rounded-md hover:bg-[#1C1917] hover:text-[#FAF8F5] dark:hover:bg-[#F5F1EB] dark:hover:text-[#12100E] transition-colors"
              >
                Apply
              </button>
            </form>

            {cart.coupons.length > 0 && (
              <div className="space-y-1.5">
                {cart.coupons.map((c) => (
                  <div
                    key={c.code}
                    className="flex justify-between text-xs text-[#7C5C3E] dark:text-[#C7A07A]"
                  >
                    <span>
                      {c.code} (-{formatPrice(c.discount_amount, cart.currency.code)})
                    </span>
                    <button type="button" onClick={() => removeCoupon(c.code)} className="underline">
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleEstimateShipping}
              className="space-y-2.5 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0]">
                  Estimate Shipping
                </p>
                {shippingPreview && (
                  <span className="text-[11px] text-[#7C5C3E] dark:text-[#C7A07A] truncate">
                    {shippingPreview.zoneName}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Shipping country"
                  value={shipCountry}
                  onChange={(e) => setShipCountry(e.target.value)}
                  className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-2.5 py-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]"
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
                <input
                  type="text"
                  value={shipState}
                  onChange={(e) => setShipState(e.target.value)}
                  placeholder="State / Region (e.g. Lagos)"
                  className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-2.5 py-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]"
                />
              </div>
              <button
                type="submit"
                disabled={estimatingShipping}
                className="w-full py-2 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] hover:border-[#1C1917] dark:hover:border-[#F5F1EB] text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] rounded-md transition-colors"
              >
                {estimatingShipping ? 'Calculating...' : 'Update Delivery Rates'}
              </button>
            </form>

            {cart.shipping_rates.length > 0 ? (
              <div className="space-y-2 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <p className="text-xs font-medium uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0]">
                  Delivery Options
                </p>
                {cart.shipping_rates.map((rate) => (
                  <label
                    key={rate.rate_id}
                    className="flex items-start justify-between gap-2 text-xs text-[#1C1917] dark:text-[#F5F1EB] cursor-pointer"
                  >
                    <span className="flex items-start gap-2">
                      <input
                        type="radio"
                        name="shipping-rate"
                        checked={rate.selected}
                        onChange={() => selectShippingRate(rate.rate_id)}
                        className="mt-0.5 accent-[#1C1917] dark:accent-[#C7A07A]"
                      />
                      <span>
                        <span className="font-medium block">{rate.name}</span>
                        {rate.description && (
                          <span className="text-[#57534E] dark:text-[#B5ABA0]">{rate.description}</span>
                        )}
                      </span>
                    </span>
                    <span className="tabular-nums font-medium shrink-0">
                      {Number(rate.price) === 0
                        ? 'Free'
                        : formatPrice(rate.price, cart.currency.code)}
                    </span>
                  </label>
                ))}
              </div>
            ) : shippingPreview && shippingPreview.rates.length > 0 ? (
              <div className="space-y-2 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <p className="text-xs font-medium uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0]">
                  Estimated Zone Rates ({shippingPreview.zoneName})
                </p>
                {shippingPreview.rates.map((rate) => (
                  <div
                    key={rate.rate_id}
                    className="flex items-start justify-between gap-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]"
                  >
                    <div>
                      <span className="font-medium block">{rate.name}</span>
                      <span className="text-[#57534E] dark:text-[#B5ABA0]">{rate.description}</span>
                    </div>
                    <span className="tabular-nums font-medium shrink-0">
                      {rate.isFree ? 'Free' : formatPrice(rate.price, 'NGN')}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="space-y-2 pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] text-sm">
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
              {Number(cart.totals.tax_total) > 0 && (
                <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
                  <span>Tax</span>
                  <span className="tabular-nums">{formatPrice(cart.totals.tax_total, cart.currency.code)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-[#1C1917] dark:text-[#F5F1EB] pt-3 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <span>Total</span>
                <span className="tabular-nums">{formatPrice(cart.totals.total, cart.currency.code)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openOrderModal()}
              className="w-full py-3.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
            >
              Proceed to Checkout
            </button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="text-xs underline text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
              >
                Open full-page checkout
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
