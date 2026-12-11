import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'footer' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={
          variant === 'footer'
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors whitespace-nowrap'
            : 'hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'footer'
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors whitespace-nowrap'
              : 'hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors whitespace-nowrap'
          }
        >
          <Share className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Install Kira Secret Skincare on iOS"
              className="w-full max-w-sm rounded-xl bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] p-6 shadow-xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="p-1 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#526075] dark:text-[#94A3B8] list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#172337] dark:text-[#F8FAFC]">Share</strong> icon in your Safari toolbar.
                </li>
                <li>
                  Scroll down and select{' '}
                  <strong className="text-[#172337] dark:text-[#F8FAFC]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
