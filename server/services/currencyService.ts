import { catalogCache } from '../cache';
import { getServerConfig } from '../config';
import { fetchWithTimeout } from '../httpClient';
import type { CurrencyCode, CurrencyFeed, CurrencyOption } from '../../src/types/commerce';

const BASELINE_CURRENCIES: CurrencyOption[] = [
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', locale: 'en-NG', rateFromNgn: 1, minorUnit: 0 },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US', rateFromNgn: 0.00078, minorUnit: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB', rateFromNgn: 0.0005, minorUnit: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE', rateFromNgn: 0.00059, minorUnit: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA', rateFromNgn: 0.00088, minorUnit: 2 },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', locale: 'en-GH', rateFromNgn: 0.0095, minorUnit: 2 },
  { code: 'XAF', symbol: 'FCFA', name: 'Central African CFA', locale: 'fr-CM', rateFromNgn: 0.39, minorUnit: 0 },
];

export interface YayCurrencyEntry {
  id: number;
  code: string;
  rate: number;
  minorUnit: number;
}

const DEFAULT_YAY_CURRENCY_MAP: Record<string, YayCurrencyEntry> = {
  NGN: { id: 14180, code: 'NGN', rate: 1, minorUnit: 0 },
  USD: { id: 14181, code: 'USD', rate: 0.00078, minorUnit: 2 },
  GBP: { id: 14182, code: 'GBP', rate: 0.00078, minorUnit: 2 },
};

const CACHE_KEY = 'fx:ngn-rates';
const YAY_CACHE_KEY = 'fx:yay-currencies';

export async function getYayCurrencyMap(): Promise<Record<string, YayCurrencyEntry>> {
  const cfg = getServerConfig();
  if (!cfg.woo.storeUrl) return {};

  const cached = catalogCache.get<Record<string, YayCurrencyEntry>>(YAY_CACHE_KEY);
  if (cached) return cached;

  try {
    const resp = await fetchWithTimeout(
      `${cfg.woo.storeUrl}/`,
      { method: 'GET', headers: { Accept: 'text/html' } },
      8000
    );
    if (resp.ok) {
      const html = await resp.text();
      const match = html.match(/"converted_currency"\s*:\s*(\[[^\]]+\])/i);
      if (match?.[1]) {
        const parsed = JSON.parse(match[1]) as Array<{
          ID?: number | string;
          currency?: string;
          rate?: number | string;
          numberDecimal?: number | string;
          status?: string | number;
        }>;
        const map: Record<string, YayCurrencyEntry> = {};
        for (const item of parsed) {
          const code = String(item.currency || '').trim().toUpperCase();
          const id = Number(item.ID || 0);
          const rate = Number(item.rate || 0);
          const enabled = item.status === undefined || String(item.status) === '1';
          if (code && Number.isInteger(id) && id > 0 && Number.isFinite(rate) && rate > 0 && enabled) {
            map[code] = {
              id,
              code,
              rate,
              minorUnit: Number.isFinite(Number(item.numberDecimal))
                ? Math.max(0, Number(item.numberDecimal))
                : code === 'NGN'
                  ? 0
                  : 2,
            };
          }
        }
        if (Object.keys(map).length > 0) {
          catalogCache.set(YAY_CACHE_KEY, map, 1000 * 60 * 30);
          return map;
        }
      }
    }
  } catch {
    // Fall back to known YayCurrency IDs when homepage probe times out
  }

  catalogCache.set(YAY_CACHE_KEY, DEFAULT_YAY_CURRENCY_MAP, 1000 * 60 * 10);
  return DEFAULT_YAY_CURRENCY_MAP;
}

export async function getYayCurrencyId(currencyCode?: string): Promise<number | null> {
  const clean = (currencyCode || '').trim().toUpperCase();
  if (!clean) return null;
  const map = await getYayCurrencyMap();
  return map[clean]?.id ?? null;
}

export async function getCurrencyFeed(): Promise<CurrencyFeed> {
  const cached = catalogCache.get<CurrencyFeed>(CACHE_KEY);
  if (cached) return cached;

  const [yayMap, liveRatesResult] = await Promise.all([
    getYayCurrencyMap().catch(() => ({} as Record<string, YayCurrencyEntry>)),
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://open.er-api.com/v6/latest/NGN', {}, 6000);
        if (!resp.ok) return null;
        return (await resp.json()) as {
          result?: string;
          time_last_update_utc?: string;
          rates?: Record<string, number>;
        };
      } catch {
        return null;
      }
    })(),
  ]);

  const hasLiveFx = Boolean(liveRatesResult?.rates && typeof liveRatesResult.rates.USD === 'number');
  const currencies: CurrencyOption[] = BASELINE_CURRENCIES.map((item) => {
    if (item.code === 'NGN') return item;
    const yayRate = yayMap[item.code]?.rate;
    if (typeof yayRate === 'number' && Number.isFinite(yayRate) && yayRate > 0) {
      return { ...item, rateFromNgn: yayRate };
    }
    const liveRate = liveRatesResult?.rates?.[item.code as CurrencyCode];
    return {
      ...item,
      rateFromNgn:
        typeof liveRate === 'number' && Number.isFinite(liveRate) && liveRate > 0
          ? liveRate
          : item.rateFromNgn,
    };
  });

  const feed: CurrencyFeed = {
    base: 'NGN',
    updatedAt: liveRatesResult?.time_last_update_utc || new Date().toISOString(),
    source: hasLiveFx || Object.keys(yayMap).length > 0 ? 'live-fx' : 'baseline',
    currencies,
  };
  catalogCache.set(CACHE_KEY, feed, hasLiveFx ? 1000 * 60 * 60 * 6 : 1000 * 60 * 15);
  return feed;
}

export function roundCurrencyAmount(value: number, minorUnit: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, Math.max(0, minorUnit));
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export async function resolveCurrencyOption(requestedCode?: string): Promise<CurrencyOption | null> {
  const feed = await getCurrencyFeed();
  const clean = (requestedCode || '').trim().toUpperCase();
  if (!clean) {
    return feed.currencies.find((c) => c.code === 'NGN') || feed.currencies[0] || null;
  }
  return feed.currencies.find((c) => c.code === clean) || null;
}

export async function convertCurrencyAmount(
  amount: number,
  sourceCurrencyCode: string,
  targetCurrency: CurrencyOption
): Promise<number> {
  if (!Number.isFinite(amount)) return 0;
  const sourceUpper = (sourceCurrencyCode || 'NGN').trim().toUpperCase();
  if (sourceUpper === targetCurrency.code) {
    return roundCurrencyAmount(amount, targetCurrency.minorUnit);
  }
  const feed = await getCurrencyFeed();
  let amountInNgn = amount;
  if (sourceUpper !== 'NGN') {
    const srcOpt = feed.currencies.find((c) => c.code === sourceUpper);
    if (srcOpt && srcOpt.rateFromNgn > 0) {
      amountInNgn = amount / srcOpt.rateFromNgn;
    }
  }
  return roundCurrencyAmount(amountInNgn * targetCurrency.rateFromNgn, targetCurrency.minorUnit);
}

export async function convertCurrencyToNgn(
  amount: number,
  sourceCurrencyCode?: string
): Promise<number> {
  if (!Number.isFinite(amount)) return 0;
  const sourceUpper = (sourceCurrencyCode || 'NGN').trim().toUpperCase();
  if (sourceUpper === 'NGN') return Math.round(amount);
  const feed = await getCurrencyFeed();
  const srcOpt = feed.currencies.find((c) => c.code === sourceUpper);
  if (srcOpt && srcOpt.rateFromNgn > 0) {
    return Math.round(amount / srcOpt.rateFromNgn);
  }
  return Math.round(amount);
}

