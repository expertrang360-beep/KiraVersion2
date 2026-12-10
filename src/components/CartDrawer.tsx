import { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { SmartImage } from './SmartImage';

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    applyCoupon,
    removeCoupon,
    navigate,
    openProductModal,
    openOrderModal,
    showToast,
    formatPrice,
    shippingConfig,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);

  useEffect(() => {
    if (!cartDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCartDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cartDrawerOpen, setCartDrawerOpen]);

  if (!cartDrawerOpen) return null;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponBusy(true);
    try {
      await applyCoupon(couponInput.trim());
      setCouponInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid coupon');
    } finally {
      setCouponBusy(false);
    }
  };

  const goTo = (path: string) => {
    setCartDrawerOpen(false);
    navigate(path);
  };

  const freeEnabled = Boolean(shippingConfig?.rules.freeShippingEnabled);
  const freeThresholdNgn = shippingConfig?.rules.freeShippingThresholdNgn || 75000;
  const subtotalNum = Number(cart.totals.subtotal || 0);
  const remainingNgn = Math.max(0, freeThresholdNgn - subtotalNum);
  const progressPct = freeThresholdNgn > 0 ? Math.min(100, (subtotalNum / freeThresholdNgn) * 100) : 100;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-[#1C1917]/40 dark:bg-black/70 backdrop-blur-xs"
        onClick={() => setCartDrawerOpen(false)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag"
        className="relative w-full max-w-md bg-[#FAF8F5] dark:bg-[#12100E] h-full flex flex-col justify-between shadow-2xl border-l border-[#E6DFD5] dark:border-[#322C26]"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E6DFD5] dark:border-[#322C26] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#1C1917] dark:text-[#F5F1EB]" strokeWidth={1.6} />
            <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
              Shopping Bag{' '}
              <span className="text-base text-[#57534E] dark:text-[#B5ABA0] tabular-nums">
                ({cart.item_count})
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="p-2 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB] rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Threshold Meter */}
        {freeEnabled && cart.items.length > 0 && (
          <div
            aria-live="polite"
            className="px-6 py-3 bg-[#F3EFE9]/80 dark:bg-[#1B1815] border-b border-[#E6DFD5] dark:border-[#322C26] space-y-2"
          >
            <div className="flex items-center gap-2 text-xs text-[#1C1917] dark:text-[#F5F1EB]">
              <Truck className="w-3.5 h-3.5 text-[#7C5C3E] dark:text-[#C7A07A] shrink-0" aria-hidden="true" />
              {remainingNgn > 0 ? (
                <p>
                  Add{' '}
                  <span className="font-semibold tabular-nums">
                    {formatPrice(remainingNgn, 'NGN')}
                  </span>{' '}
                  more for complimentary domestic standard shipping
                </p>
              ) : (
                <p className="font-medium text-[#166534] dark:text-[#86EFAC]">
                  Complimentary domestic standard shipping unlocked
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

        {/* Line items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cart.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Your bag is empty</p>
              <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0] max-w-xs">
                Explore our botanical serums, barrier creams, and gentle cleansers to begin your ritual.
              </p>
              <button
                type="button"
                onClick={() => goTo('/shop')}
                className="mt-6 px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
              >
                Explore Shop
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6DFD5] dark:divide-[#322C26]">
              {cart.items.map((item) => (
                <li key={item.key} className="py-4 flex gap-4">
                  <div className="w-20 h-20 rounded-md overflow-hidden bg-[#F3EFE9] dark:bg-[#1B1815] shrink-0">
                    <SmartImage src={item.image} alt={item.name} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`/product/${item.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          openProductModal(item.slug);
                        }}
                        className="text-sm font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:text-[#7C5C3E] dark:hover:text-[#C7A07A] line-clamp-2"
                      >
                        {item.name}
                      </a>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.key, 0)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#57534E] dark:text-[#B5ABA0] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.variation.length > 0 && (
                      <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#B5ABA0]">
                        {item.variation.map((v) => `${v.attribute}: ${v.value}`).join(' · ')}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] rounded-md">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-medium tabular-nums text-[#1C1917] dark:text-[#F5F1EB]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F1EB] tabular-nums">
                        {formatPrice(item.line_total, cart.currency.code)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer totals & actions */}
        {cart.items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E6DFD5] dark:border-[#322C26] bg-[#F3EFE9]/70 dark:bg-[#1B1815] space-y-4">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <label htmlFor="cart-coupon-input" className="sr-only">
                Coupon code
              </label>
              <input
                id="cart-coupon-input"
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon code"
                className="flex-1 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-xs text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
              />
              <button
                type="submit"
                disabled={couponBusy}
                className="px-4 py-2 border border-[#1C1917] dark:border-[#F5F1EB] text-[#1C1917] dark:text-[#F5F1EB] text-xs font-medium rounded-md hover:bg-[#1C1917] hover:text-[#FAF8F5] dark:hover:bg-[#F5F1EB] dark:hover:text-[#12100E] transition-colors whitespace-nowrap"
              >
                {couponBusy ? 'Applying...' : 'Apply'}
              </button>
            </form>

            {cart.coupons.length > 0 && (
              <div className="space-y-1">
                {cart.coupons.map((c) => (
                  <div
                    key={c.code}
                    className="flex items-center justify-between text-xs text-[#7C5C3E] dark:text-[#C7A07A]"
                  >
                    <span>
                      Coupon {c.code} (-{formatPrice(c.discount_amount, cart.currency.code)})
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCoupon(c.code)}
                      className="underline hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#57534E] dark:text-[#B5ABA0]">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatPrice(cart.totals.subtotal, cart.currency.code)}
                </span>
              </div>
              {Number(cart.totals.discount_total) > 0 && (
                <div className="flex justify-between text-[#7C5C3E] dark:text-[#C7A07A]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -{formatPrice(cart.totals.discount_total, cart.currency.code)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-[#1C1917] dark:text-[#F5F1EB] pt-2 border-t border-[#E6DFD5] dark:border-[#322C26]">
                <span>Estimated Total</span>
                <span className="tabular-nums">
                  {formatPrice(cart.totals.total, cart.currency.code)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => goTo('/cart')}
                className="py-3 px-4 border border-[#1C1917] dark:border-[#F5F1EB] text-[#1C1917] dark:text-[#F5F1EB] text-sm font-medium rounded-md hover:bg-white dark:hover:bg-[#221E1A] transition-colors"
              >
                View Bag
              </button>
              <button
                type="button"
                onClick={openOrderModal}
                className="py-3 px-4 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
              >
                Checkout
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
