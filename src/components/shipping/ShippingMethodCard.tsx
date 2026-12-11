import { useStore } from '../../context/StoreContext';
import { formatMoney } from '../../lib/format';
import type { ShippingRate } from '../../types/commerce';

export function ShippingMethodCard({
  rate,
  inputName,
  cartCurrencyCode,
  cartCurrencySymbol,
  disabled,
  onSelect,
}: {
  rate: ShippingRate;
  inputName: string;
  cartCurrencyCode: string;
  cartCurrencySymbol: string;
  disabled?: boolean;
  onSelect: (rateId: string, packageId?: number) => void;
}) {
  const { currency, formatPrice } = useStore();
  const numericPrice = Number(rate.price || 0);
  const sourceCurrency = rate.currency_code || cartCurrencyCode || 'NGN';
  const sourceSymbol = rate.currency_symbol || cartCurrencySymbol || '₦';
  const showBaseNote = numericPrice > 0 && currency.code !== sourceCurrency;

  return (
    <label
      className={`block border rounded-lg p-3.5 transition-colors ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      } ${
        rate.selected
          ? 'border-[#172337] dark:border-[#F8FAFC] bg-white dark:bg-[#172337]'
          : 'border-[#E2E8F0] dark:border-[#25344D] bg-[#FFFFFF]/70 dark:bg-[#131C2E] hover:border-[#2370F4] dark:hover:border-[#60A5FA]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <input
            type="radio"
            name={inputName}
            value={rate.rate_id}
            checked={rate.selected}
            disabled={disabled}
            onChange={() => onSelect(rate.rate_id, rate.package_id)}
            className="mt-0.5 accent-[#172337] dark:accent-[#60A5FA] shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <span className="block text-xs sm:text-sm font-medium text-[#172337] dark:text-[#F8FAFC] leading-snug">
              {rate.name}
            </span>
            {rate.description && (
              <span className="block text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                {rate.description}
              </span>
            )}
            {rate.delivery_time && (
              <span className="block text-[11px] text-[#2370F4] dark:text-[#60A5FA]">
                {rate.delivery_time}
              </span>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="block text-xs sm:text-sm font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {numericPrice === 0 ? 'Free' : formatPrice(rate.price, sourceCurrency)}
          </span>
          {showBaseNote && (
            <span className="block text-[10px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              ({formatMoney(rate.price, sourceSymbol, sourceCurrency)})
            </span>
          )}
        </div>
      </div>
    </label>
  );
}
