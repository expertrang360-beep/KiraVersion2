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
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors whitespace-nowrap'
            : 'hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors whitespace-nowrap'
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
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors whitespace-nowrap'
              : 'hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors whitespace-nowrap'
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
              className="w-full max-w-sm rounded-xl bg-[#FAF8F5] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] p-6 shadow-xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="p-1 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#57534E] dark:text-[#B5ABA0] list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#1C1917] dark:text-[#F5F1EB]">Share</strong> icon in your Safari toolbar.
                </li>
                <li>
                  Scroll down and select{' '}
                  <strong className="text-[#1C1917] dark:text-[#F5F1EB]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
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
