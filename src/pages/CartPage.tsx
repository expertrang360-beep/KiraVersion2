import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2, Truck } from 'lucide-react';
import {
  ShippingAddressForm,
  ShippingMethodSelector,
  ShippingRateSummary,
} from '../components/shipping';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { applyPageSeo } from '../lib/seo';
import type { ShippingDestination } from '../types/commerce';

export function CartPage() {
  const {
    cart,
    customer,
    shippingLoading,
    shippingError,
    shippingUnavailableReason,
    updateCartQuantity,
    applyCoupon,
    removeCoupon,
    calculateShippingRates,
    updateShippingAddress,
    selectShippingMethod,
    navigate,
    openProductModal,
    openOrderModal,
    showToast,
    formatPrice,
  } = useStore();

  const [couponCode, setCouponCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [destination, setDestination] = useState<ShippingDestination>(() => ({
    country:
      cart.shipping_packages?.[0]?.destination?.country ||
      cart.shipping_address?.country ||
      customer?.shipping?.country ||
      'NG',
    state:
      cart.shipping_packages?.[0]?.destination?.state ||
      cart.shipping_address?.state ||
      customer?.shipping?.state ||
      '',
    city:
      cart.shipping_packages?.[0]?.destination?.city ||
      cart.shipping_address?.city ||
      customer?.shipping?.city ||
      '',
    postcode:
      cart.shipping_packages?.[0]?.destination?.postcode ||
      cart.shipping_address?.postcode ||
      customer?.shipping?.postcode ||
      '',
  }));

  useEffect(() => {
    applyPageSeo({
      title: 'Shopping Bag – Kira Secret Skincare',
      description: 'Review your Kira Secret Skincare shopping bag, estimate shipping, and proceed to checkout.',
      canonicalPath: '/cart',
      noIndex: true,
    });
  }, []);

  // Sync local shipping estimator fields with authoritative WooCommerce cart destination when loaded
  useEffect(() => {
    const remote = cart.shipping_packages?.[0]?.destination || cart.shipping_address;
    if (remote?.country) {
      setDestination((prev) => ({
        country: prev.country || remote.country || 'NG',
        state: prev.state || remote.state || '',
        city: prev.city || remote.city || '',
        postcode: prev.postcode || remote.postcode || '',
      }));
    }
  }, [cart.shipping_packages, cart.shipping_address]);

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

  const handleUpdateDestination = async (next: ShippingDestination) => {
    try {
      const res = await updateShippingAddress({
        country: next.country || 'NG',
        state: next.state || '',
        city: next.city || '',
        postcode: next.postcode || '',
      });
      if (res.rates.length > 0) {
        showToast('Delivery rates updated from WooCommerce');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to calculate shipping rates');
    }
  };

  const handleSelectMethod = async (rateId: string, packageId?: number) => {
    try {
      await selectShippingMethod(rateId, packageId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to select shipping method');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">Shopping Bag</h1>
          <p className="mt-1 text-sm text-[#526075] dark:text-[#94A3B8] tabular-nums">
            {cart.item_count} {cart.item_count === 1 ? 'item' : 'items'}
            {cart.formatted_weight ? ` · Total Weight: ${cart.formatted_weight}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/shipping-delivery')}
          className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
        >
          Delivery Zones &amp; Policy
        </button>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            Your shopping bag is currently empty
          </p>
          <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8]">
            Discover our botanical serums, barrier creams, and cleansers.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-6 px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md"
          >
            Continue Shopping
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-8 space-y-4">
            {cart.free_shipping_notice && (
              <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 flex items-center gap-2.5 text-xs text-[#172337] dark:text-[#F8FAFC]">
                <Truck className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0" />
                <p>{cart.free_shipping_notice}</p>
              </div>
            )}

            <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
              {cart.items.map((item) => (
                <div key={item.key} className="py-6 flex gap-5">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-lg overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] shrink-0">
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
                          className="text-base font-medium text-[#172337] dark:text-[#F8FAFC] hover:text-[#2370F4] dark:hover:text-[#60A5FA]"
                        >
                          {item.name}
                        </a>
                        {item.variation.length > 0 && (
                          <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8]">
                            {item.variation.map((v) => `${v.attribute}: ${v.value}`).join(' · ')}
                          </p>
                        )}
                        {item.sku && (
                          <p className="mt-0.5 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                            SKU: {item.sku}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.key, 0)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#526075] dark:text-[#94A3B8] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-9 h-9 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-medium tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-9 h-9 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-base font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                        {formatPrice(item.line_total, cart.currency.code)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="lg:col-span-4 bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-5">
            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Order Summary</h2>

            <form onSubmit={handleCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Coupon code"
                className="flex-1 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-xs font-medium rounded-md hover:bg-[#172337] hover:text-[#FFFFFF] dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] transition-colors"
              >
                Apply
              </button>
            </form>

            {cart.coupons.length > 0 && (
              <div className="space-y-1.5">
                {cart.coupons.map((c) => (
                  <div
                    key={c.code}
                    className="flex justify-between text-xs text-[#2370F4] dark:text-[#60A5FA]"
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

            {cart.needs_shipping !== false && (
              <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-[#25344D]">
                <p className="text-xs font-medium uppercase tracking-wide text-[#526075] dark:text-[#94A3B8]">
                  Estimate Shipping
                </p>
                <ShippingAddressForm
                  value={destination}
                  onChange={setDestination}
                  onSubmit={handleUpdateDestination}
                  loading={shippingLoading}
                  compact
                  submitLabel="Update Delivery Rates"
                  idPrefix="cart-shipping"
                />
              </div>
            )}

            <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-[#25344D]">
              <p className="text-xs font-medium uppercase tracking-wide text-[#526075] dark:text-[#94A3B8]">
                Delivery Options
              </p>
              <ShippingMethodSelector
                cart={cart}
                loading={shippingLoading}
                error={shippingError}
                unavailableReason={shippingUnavailableReason}
                inputNamePrefix="cart-shipping-rate"
                onSelect={handleSelectMethod}
                onRetry={() => void calculateShippingRates(destination)}
              />
            </div>

            <ShippingRateSummary cart={cart} shippingLoading={shippingLoading} />

            <button
              type="button"
              onClick={() => openOrderModal()}
              className="w-full py-3.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors"
            >
              Proceed to Checkout
            </button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="text-xs underline text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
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
