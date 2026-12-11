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
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md bg-[#172337] dark:bg-[#172337] text-[#FFFFFF] dark:text-[#F8FAFC] border border-[#E2E8F0]/20 dark:border-[#25344D] px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#60A5FA]" />
      <span>Offline Mode — Cached storefront view active</span>
    </div>
  );
};
