import { PackageCheck, Scale, Truck } from 'lucide-react';
import type { CartState } from '../../types/commerce';
import { ShippingErrorState } from './ShippingErrorState';
import { ShippingLoadingState } from './ShippingLoadingState';
import { ShippingMethodCard } from './ShippingMethodCard';
import { ShippingUnavailableState } from './ShippingUnavailableState';

export function ShippingMethodSelector({
  cart,
  loading,
  error,
  unavailableReason,
  inputNamePrefix = 'shipping-method',
  onSelect,
  onRetry,
}: {
  cart: CartState;
  loading?: boolean;
  error?: string | null;
  unavailableReason?: string | null;
  inputNamePrefix?: string;
  onSelect: (rateId: string, packageId?: number) => void;
  onRetry?: () => void;
}) {
  if (cart.items.length > 0 && cart.needs_shipping === false) {
    return (
      <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 flex items-start gap-2.5 text-xs text-[#526075] dark:text-[#94A3B8]">
        <PackageCheck className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
        <span>Your bag contains digital items only. No physical shipping is required.</span>
      </div>
    );
  }

  if (loading) {
    return <ShippingLoadingState />;
  }

  if (error) {
    return <ShippingErrorState error={error} onRetry={onRetry} />;
  }

  const dest = cart.shipping_packages?.[0]?.destination || cart.shipping_address;
  const hasDestination = Boolean(dest?.country);
  const packages =
    cart.shipping_packages && cart.shipping_packages.length > 0
      ? cart.shipping_packages
      : cart.shipping_rates.length > 0
        ? [
            {
              package_id: 0,
              name: 'Shipment',
              destination: dest || {},
              rates: cart.shipping_rates,
            },
          ]
        : [];

  const totalRates = packages.reduce((sum, p) => sum + p.rates.length, 0);

  if (totalRates === 0) {
    return (
      <ShippingUnavailableState
        country={dest?.country}
        state={dest?.state}
        hasDestination={hasDestination}
        reason={unavailableReason}
      />
    );
  }

  return (
    <div className="space-y-3">
      {(cart.formatted_weight || cart.free_shipping_notice) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526075] dark:text-[#94A3B8]">
          {cart.formatted_weight && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Scale className="w-3.5 h-3.5 text-[#2370F4] dark:text-[#60A5FA]" />
              <span>Parcel Weight: {cart.formatted_weight}</span>
            </span>
          )}
          {cart.free_shipping_notice && (
            <span className="inline-flex items-center gap-1.5 text-[#2370F4] dark:text-[#60A5FA]">
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>{cart.free_shipping_notice}</span>
            </span>
          )}
        </div>
      )}

      {packages.map((pkg, pkgIdx) => (
        <div key={pkg.package_id} className="space-y-2">
          {packages.length > 1 && (
            <div className="flex items-center justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
              <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                {pkg.name || `Package ${pkgIdx + 1}`}
              </span>
              {pkg.items && pkg.items.length > 0 && (
                <span className="truncate max-w-[220px]">
                  {pkg.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                </span>
              )}
            </div>
          )}

          <div className="space-y-2">
            {pkg.rates.map((rate) => (
              <ShippingMethodCard
                key={rate.rate_id}
                rate={rate}
                inputName={`${inputNamePrefix}-pkg-${pkg.package_id}`}
                cartCurrencyCode={cart.currency.code}
                cartCurrencySymbol={cart.currency.symbol}
                disabled={loading}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
