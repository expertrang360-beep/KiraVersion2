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

  const freeNotice = cart.free_shipping_notice;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-[#172337]/40 dark:bg-black/70 backdrop-blur-xs"
        onClick={() => setCartDrawerOpen(false)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag"
        className="relative w-full max-w-md bg-[#FFFFFF] dark:bg-[#0B111D] h-full flex flex-col justify-between shadow-2xl border-l border-[#E2E8F0] dark:border-[#25344D]"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#172337] dark:text-[#F8FAFC]" strokeWidth={1.6} />
            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
              Shopping Bag{' '}
              <span className="text-base text-[#526075] dark:text-[#94A3B8] tabular-nums">
                ({cart.item_count})
              </span>
              {cart.formatted_weight && (
                <span className="text-xs text-[#2370F4] dark:text-[#60A5FA] font-sans font-medium tabular-nums">
                  · {cart.formatted_weight}
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="p-2 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC] rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* WooCommerce Free Shipping Notice (if configured on store) */}
        {freeNotice && cart.items.length > 0 && (
          <div
            aria-live="polite"
            className="px-6 py-3 bg-[#F4F7FC]/80 dark:bg-[#131C2E] border-b border-[#E2E8F0] dark:border-[#25344D]"
          >
            <div className="flex items-center gap-2 text-xs text-[#172337] dark:text-[#F8FAFC]">
              <Truck className="w-3.5 h-3.5 text-[#2370F4] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
              <p>{freeNotice}</p>
            </div>
          </div>
        )}

        {/* Line items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cart.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Your bag is empty</p>
              <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8] max-w-xs">
                Explore our botanical serums, barrier creams, and gentle cleansers to begin your ritual.
              </p>
              <button
                type="button"
                onClick={() => goTo('/shop')}
                className="mt-6 px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors"
              >
                Explore Shop
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
              {cart.items.map((item) => (
                <li key={item.key} className="py-4 flex gap-4">
                  <div className="w-20 h-20 rounded-md overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] shrink-0">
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
                        className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC] hover:text-[#2370F4] dark:hover:text-[#60A5FA] line-clamp-2"
                      >
                        {item.name}
                      </a>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.key, 0)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#526075] dark:text-[#94A3B8] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.variation.length > 0 && (
                      <p className="mt-0.5 text-xs text-[#526075] dark:text-[#94A3B8]">
                        {item.variation.map((v) => `${v.attribute}: ${v.value}`).join(' · ')}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-medium tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.key, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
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
          <div className="px-6 py-5 border-t border-[#E2E8F0] dark:border-[#25344D] bg-[#F4F7FC]/70 dark:bg-[#131C2E] space-y-4">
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
                className="flex-1 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
              />
              <button
                type="submit"
                disabled={couponBusy}
                className="px-4 py-2 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-xs font-medium rounded-md hover:bg-[#172337] hover:text-[#FFFFFF] dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] transition-colors whitespace-nowrap"
              >
                {couponBusy ? 'Applying...' : 'Apply'}
              </button>
            </form>

            {cart.coupons.length > 0 && (
              <div className="space-y-1">
                {cart.coupons.map((c) => (
                  <div
                    key={c.code}
                    className="flex items-center justify-between text-xs text-[#2370F4] dark:text-[#60A5FA]"
                  >
                    <span>
                      Coupon {c.code} (-{formatPrice(c.discount_amount, cart.currency.code)})
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCoupon(c.code)}
                      className="underline hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatPrice(cart.totals.subtotal, cart.currency.code)}
                </span>
              </div>
              {Number(cart.totals.discount_total) > 0 && (
                <div className="flex justify-between text-[#2370F4] dark:text-[#60A5FA]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -{formatPrice(cart.totals.discount_total, cart.currency.code)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-[#172337] dark:text-[#F8FAFC] pt-2 border-t border-[#E2E8F0] dark:border-[#25344D]">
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
                className="py-3 px-4 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-sm font-medium rounded-md hover:bg-white dark:hover:bg-[#172337] transition-colors"
              >
                View Bag
              </button>
              <button
                type="button"
                onClick={openOrderModal}
                className="py-3 px-4 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors"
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
