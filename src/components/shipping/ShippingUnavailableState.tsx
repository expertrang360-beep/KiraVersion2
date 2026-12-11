import { MapPinOff, Truck } from 'lucide-react';
import { resolveCountryName } from '../../lib/shippingCountries';

export function ShippingUnavailableState({
  country,
  state,
  hasDestination,
  reason,
}: {
  country?: string;
  state?: string;
  hasDestination?: boolean;
  reason?: string | null;
}) {
  const destinationLabel = [state, resolveCountryName(country)].filter(Boolean).join(', ');

  if (!hasDestination) {
    return (
      <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 flex items-start gap-3 text-xs text-[#526075] dark:text-[#94A3B8]">
        <Truck className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
            Enter your delivery destination
          </p>
          <p className="leading-relaxed">
            Provide your country, state, and city above, then update your delivery address to view live shipping options and prices.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="bg-[#F4F7FC]/90 dark:bg-[#131C2E] border border-[#D6CCC0] dark:border-[#3E372F] rounded-lg p-4 flex items-start gap-3 text-xs text-[#526075] dark:text-[#94A3B8]"
    >
      <MapPinOff className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
          No shipping method available{destinationLabel ? ` for ${destinationLabel}` : ''}
        </p>
        <p className="leading-relaxed">
          {reason ||
            'No shipping methods match your delivery address or current cart weight. Please check your country and state details or contact our skincare concierge for assistance.'}
        </p>
      </div>
    </div>
  );
}
