import { Truck } from 'lucide-react';
import { formatMoney } from '../../lib/format';
import { resolveCountryName } from '../../lib/shippingCountries';
import type { OrderRecord } from '../../types/commerce';

export function OrderShippingSummary({ order }: { order: OrderRecord }) {
  const shippingLines = order.shipping_lines || [];
  const addressParts = [
    order.shipping.address_1,
    order.shipping.address_2,
    [order.shipping.city, order.shipping.state].filter(Boolean).join(', '),
    [resolveCountryName(order.shipping.country), order.shipping.postcode].filter(Boolean).join(' '),
  ].filter(Boolean);

  return (
    <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-3 text-xs">
      <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
        <Truck className="w-3.5 h-3.5 text-[#2370F4] dark:text-[#60A5FA]" />
        <span>Shipping Summary</span>
      </div>

      {addressParts.length > 0 && (
        <div className="text-[#526075] dark:text-[#94A3B8] space-y-0.5">
          {(order.shipping.first_name || order.shipping.last_name) && (
            <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
              {order.shipping.first_name} {order.shipping.last_name}
            </p>
          )}
          {addressParts.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}

      {shippingLines.length > 0 ? (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-1.5">
          {shippingLines.map((line, idx) => (
            <div
              key={line.id ?? `${line.method_id}-${idx}`}
              className="flex items-center justify-between gap-4 text-[#172337] dark:text-[#F8FAFC]"
            >
              <span className="font-medium">{line.method_title}</span>
              <span className="tabular-nums font-medium shrink-0">
                {Number(line.total) === 0
                  ? 'Free'
                  : formatMoney(line.total, order.currency_symbol, order.currency)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-[#526075] dark:text-[#94A3B8]">
          <span>Shipping Total</span>
          <span className="tabular-nums font-medium text-[#172337] dark:text-[#F8FAFC]">
            {Number(order.shipping_total) > 0
              ? formatMoney(order.shipping_total, order.currency_symbol, order.currency)
              : 'Free / Not Charged'}
          </span>
        </div>
      )}

      {order.formatted_weight && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-[#526075] dark:text-[#94A3B8]">
          <span>Parcel Weight</span>
          <span className="tabular-nums font-medium text-[#172337] dark:text-[#F8FAFC]">
            {order.formatted_weight}
          </span>
        </div>
      )}

      {order.customer_note && (
        <p className="pt-1 text-[#526075] dark:text-[#94A3B8]">
          Delivery Note: <span className="text-[#172337] dark:text-[#F8FAFC]">{order.customer_note}</span>
        </p>
      )}
    </div>
  );
}
