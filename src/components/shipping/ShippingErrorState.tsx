import { AlertCircle, RefreshCw } from 'lucide-react';

export function ShippingErrorState({
  error,
  onRetry,
}: {
  error: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] rounded-lg p-4 space-y-3"
    >
      <div className="flex items-start gap-2.5 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">Unable to retrieve shipping rates</p>
          <p className="leading-relaxed">{error}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#172337] border border-[#FECACA] dark:border-[#7F2929] text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] rounded-md hover:opacity-90 transition-opacity"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Calculation</span>
        </button>
      )}
    </div>
  );
}
