import { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { trackAnalyticsEvent } from '../lib/analytics';

export function WhatsAppConcierge() {
  const { cart, currentPath } = useStore();
  const [tooltipDismissed, setTooltipDismissed] = useState(false);

  const rawPhone = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '+2347036535661';
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '');

  let defaultMsg = 'Hello Kira Secret Skincare, I would like consultation and advice on the best routine for my skin shade.';

  if (currentPath.startsWith('/checkout')) {
    defaultMsg = `Hello Kira Secret Skincare, I am at checkout with ${cart.item_count} item${cart.item_count === 1 ? '' : 's'} (${cart.currency.symbol}${cart.totals.total}). I need assistance with payment or delivery options.`;
  } else if (cart.item_count > 0) {
    defaultMsg = `Hello Kira Secret Skincare, I have ${cart.item_count} item${cart.item_count === 1 ? '' : 's'} in my bag (${cart.currency.symbol}${cart.totals.total}). I would like help completing my order.`;
  } else if (currentPath.startsWith('/product/')) {
    defaultMsg = 'Hello Kira Secret Skincare, I am viewing a product in your catalog and would like recommendations for my skin shade.';
  }

  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(defaultMsg)}`;

  return (
    <div className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-30 flex items-end gap-3 pointer-events-none">
      {/* Optional contextual prompt badge */}
      {!tooltipDismissed && (
        <div className="hidden sm:flex items-center gap-2.5 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-full pl-3.5 pr-2 py-1.5 shadow-md pointer-events-auto transition-all animate-in fade-in slide-in-from-bottom-2 duration-300">
          <span className="text-xs font-medium text-[#172337] dark:text-[#F8FAFC]">
            {cart.item_count > 0 ? 'Need help ordering?' : 'Skin Routine Advice?'}
          </span>
          <button
            type="button"
            onClick={() => setTooltipDismissed(true)}
            aria-label="Dismiss chat prompt"
            className="text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC] p-0.5 rounded-full"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Action Button */}
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackAnalyticsEvent({ type: 'whatsapp_click', path: currentPath })}
        aria-label="Chat with Kira Secret Skincare concierge on WhatsApp"
        className="pointer-events-auto flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#25D366] text-white shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2 dark:focus:ring-offset-[#0B111D]"
      >
        <MessageCircle className="w-6 h-6 sm:w-7 sm:h-7 fill-white" />
      </a>
    </div>
  );
}
