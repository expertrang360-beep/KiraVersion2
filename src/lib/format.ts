import type { CurrencyOption } from '../types/commerce';

export const DEFAULT_NGN_CURRENCY: CurrencyOption = {
  code: 'NGN',
  symbol: '₦',
  name: 'Nigerian Naira',
  locale: 'en-NG',
  rateFromNgn: 1,
  minorUnit: 0,
};

const CURRENCY_DEFAULT_LOCALES: Record<string, string> = {
  NGN: 'en-NG',
  USD: 'en-US',
  GBP: 'en-GB',
  EUR: 'en-IE',
  CAD: 'en-CA',
  GHS: 'en-GH',
  XAF: 'fr-CM',
};

export function formatMoney(
  value: string | number | undefined | null,
  currencySymbol = '₦',
  currencyCode = 'NGN',
  locale?: string
): string {
  const num = Number(value ?? 0);
  const upperCode = (currencyCode || 'NGN').toUpperCase();
  if (!Number.isFinite(num)) return `${currencySymbol}0`;
  const effectiveLocale = locale || CURRENCY_DEFAULT_LOCALES[upperCode] || 'en-NG';
  try {
    return new Intl.NumberFormat(effectiveLocale, {
      style: 'currency',
      currency: upperCode,
      maximumFractionDigits: upperCode === 'NGN' || upperCode === 'XAF' ? (num % 1 === 0 ? 0 : 2) : 2,
    }).format(num);
  } catch {
    return `${currencySymbol}${num.toLocaleString()}`;
  }
}

export function convertAmount(
  amount: string | number | undefined | null,
  targetCurrency: CurrencyOption,
  sourceCurrencyCode = 'NGN',
  allCurrencies: CurrencyOption[] = []
): number {
  const numeric = Number(amount ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  const sourceUpper = (sourceCurrencyCode || 'NGN').toUpperCase();
  if (sourceUpper === targetCurrency.code) return numeric;

  let amountInNgn = numeric;
  if (sourceUpper !== 'NGN') {
    const sourceOption = allCurrencies.find((c) => c.code === sourceUpper);
    if (sourceOption && sourceOption.rateFromNgn > 0) {
      amountInNgn = numeric / sourceOption.rateFromNgn;
    }
  }

  return amountInNgn * targetCurrency.rateFromNgn;
}

export function formatConvertedMoney(
  value: string | number | undefined | null,
  targetCurrency: CurrencyOption,
  sourceCurrencyCode = 'NGN',
  allCurrencies: CurrencyOption[] = []
): string {
  const converted = convertAmount(value, targetCurrency, sourceCurrencyCode, allCurrencies);
  return formatMoney(converted, targetCurrency.symbol, targetCurrency.code, targetCurrency.locale);
}

export function formatDateShort(iso: string | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatOrderStatus(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pending Payment',
    processing: 'Processing',
    'on-hold': 'On Hold',
    completed: 'Completed',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
    failed: 'Payment Failed',
  };
  return map[status] || status.charAt(0).toUpperCase() + status.slice(1);
}
