import { catalogCache } from '../cache';
import { fetchWithTimeout } from '../httpClient';
import type { CurrencyCode, CurrencyFeed, CurrencyOption } from '../../src/types/commerce';

const BASELINE_CURRENCIES: CurrencyOption[] = [
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', locale: 'en-NG', rateFromNgn: 1, minorUnit: 0 },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US', rateFromNgn: 0.00063, minorUnit: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB', rateFromNgn: 0.0005, minorUnit: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE', rateFromNgn: 0.00059, minorUnit: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA', rateFromNgn: 0.00088, minorUnit: 2 },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', locale: 'en-GH', rateFromNgn: 0.0095, minorUnit: 2 },
  { code: 'XAF', symbol: 'FCFA', name: 'Central African CFA', locale: 'fr-CM', rateFromNgn: 0.39, minorUnit: 0 },
];

const CACHE_KEY = 'fx:ngn-rates';

export async function getCurrencyFeed(): Promise<CurrencyFeed> {
  const cached = catalogCache.get<CurrencyFeed>(CACHE_KEY);
  if (cached) return cached;

  try {
    const resp = await fetchWithTimeout('https://open.er-api.com/v6/latest/NGN', {}, 6000);
    if (resp.ok) {
      const json = (await resp.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };

      if (json?.rates && typeof json.rates.USD === 'number') {
        const currencies: CurrencyOption[] = BASELINE_CURRENCIES.map((item) => {
          if (item.code === 'NGN') return item;
          const liveRate = json.rates?.[item.code as CurrencyCode];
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
          updatedAt: json.time_last_update_utc || new Date().toISOString(),
          source: 'live-fx',
          currencies,
        };
        catalogCache.set(CACHE_KEY, feed, 1000 * 60 * 60 * 6);
        return feed;
      }
    }
  } catch {
    // Fall back to curated baseline FX rates
  }

  const fallback: CurrencyFeed = {
    base: 'NGN',
    updatedAt: new Date().toISOString(),
    source: 'baseline',
    currencies: BASELINE_CURRENCIES,
  };
  catalogCache.set(CACHE_KEY, fallback, 1000 * 60 * 15);
  return fallback;
}
