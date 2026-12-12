import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { CurrencyCode } from '../types/commerce';

export function FloatingCurrencySwitcher() {
  const { currencies, currency, setCurrencyCode } = useStore();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-5 left-4 z-30 sm:hidden"
    >
      {open && (
        <div
          role="listbox"
          aria-label="Select display currency"
          className="absolute bottom-14 left-0 w-52 rounded-xl bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] shadow-xl p-1.5 space-y-0.5"
        >
          <div className="px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#94A3B8] border-b border-[#E2E8F0] dark:border-[#25344D] mb-1">
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Currency</span>
          </div>
          {currencies.map((c) => {
            const active = c.code === currency.code;
            return (
              <button
                key={c.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setCurrencyCode(c.code as CurrencyCode);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                  active
                    ? 'bg-[#2370F4]/10 dark:bg-[#2370F4]/20 text-[#2370F4] dark:text-[#60A5FA] font-semibold'
                    : 'text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#172337]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-5 text-center font-semibold tabular-nums shrink-0">
                    {c.symbol}
                  </span>
                  <span className="tabular-nums">{c.code}</span>
                  <span className="text-[#526075] dark:text-[#94A3B8] truncate font-normal">
                    {c.name}
                  </span>
                </span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Change currency (current: ${currency.code})`}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="w-12 h-12 rounded-full bg-[#FFFFFF] dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC] shadow-lg hover:border-[#2370F4] dark:hover:border-[#60A5FA] active:scale-95 transition-all duration-150 flex flex-col items-center justify-center leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2370F4]"
      >
        <span className="text-sm font-bold tabular-nums">{currency.symbol}</span>
        <span className="text-[9px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#94A3B8] mt-0.5 tabular-nums">
          {currency.code}
        </span>
      </button>
    </div>
  );
}
