import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md bg-[#1C1917] dark:bg-[#221E1A] text-[#FAF8F5] dark:text-[#F5F1EB] border border-[#E6DFD5]/20 dark:border-[#322C26] px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#C7A07A]" />
      <span>Offline Mode — Cached storefront view active</span>
    </div>
  );
};
