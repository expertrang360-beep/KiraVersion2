import { Loader2 } from 'lucide-react';

export function ShippingLoadingState({
  message = 'Calculating live WooCommerce shipping rates...',
}: {
  message?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-3"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
        <Loader2 className="w-4 h-4 animate-spin text-[#2370F4] dark:text-[#60A5FA] shrink-0" />
        <span>{message}</span>
      </div>
      <div className="space-y-2 animate-pulse">
        <div className="h-11 bg-[#F4F7FC] dark:bg-[#172337] rounded-md" />
        <div className="h-11 bg-[#F4F7FC] dark:bg-[#172337] rounded-md" />
      </div>
    </div>
  );
}
