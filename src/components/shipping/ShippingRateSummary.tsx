import { useStore } from '../../context/StoreContext';
import type { CartState } from '../../types/commerce';

export function ShippingRateSummary({
  cart,
  shippingLoading = false,
}: {
  cart: CartState;
  shippingLoading?: boolean;
}) {
  const { formatPrice } = useStore();
  const selectedRate = cart.shipping_rates.find((r) => r.selected);
  const shippingCost = Number(cart.totals.shipping_total || 0);
  const hasRates = cart.shipping_rates.length > 0;
  const needsShipping = cart.needs_shipping !== false;

  return (
    <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] text-sm">
      <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
        <span>Subtotal</span>
        <span className="tabular-nums">{formatPrice(cart.totals.subtotal, cart.currency.code)}</span>
      </div>

      {cart.formatted_weight && (
        <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
          <span>Parcel Weight</span>
          <span className="tabular-nums font-medium text-[#172337] dark:text-[#F8FAFC]">
            {cart.formatted_weight}
          </span>
        </div>
      )}

      {Number(cart.totals.discount_total) > 0 && (
        <div className="flex justify-between text-[#2370F4] dark:text-[#60A5FA]">
          <span>Discount</span>
          <span className="tabular-nums">
            -{formatPrice(cart.totals.discount_total, cart.currency.code)}
          </span>
        </div>
      )}

      {needsShipping && (
        <div className="flex justify-between gap-4 text-[#526075] dark:text-[#94A3B8]">
          <span className="min-w-0">
            <span className="block">Shipping</span>
            {selectedRate && (
              <span className="block text-[11px] text-[#2370F4] dark:text-[#60A5FA] truncate max-w-[210px]">
                {selectedRate.name}
              </span>
            )}
          </span>
          <span className="tabular-nums shrink-0 text-right">
            {shippingLoading
              ? 'Calculating...'
              : hasRates && selectedRate
                ? shippingCost === 0
                  ? 'Free'
                  : formatPrice(cart.totals.shipping_total, cart.currency.code)
                : 'Enter address'}
          </span>
        </div>
      )}

      {Number(cart.totals.tax_total) > 0 && (
        <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
          <span>Tax</span>
          <span className="tabular-nums">{formatPrice(cart.totals.tax_total, cart.currency.code)}</span>
        </div>
      )}

      <div className="flex justify-between font-semibold text-base text-[#172337] dark:text-[#F8FAFC] pt-3 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <span>Total</span>
        <span className="tabular-nums">{formatPrice(cart.totals.total, cart.currency.code)}</span>
      </div>
    </div>
  );
}
