import type { AnalyticsEventType, PublicAnalyticsConfig } from '../types/commerce';
import { applySearchConsoleVerification } from './seo';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const SESSION_STORAGE_KEY = 'kira_analytics_session_id';

let cachedConfig: PublicAnalyticsConfig | null = null;
let configPromise: Promise<PublicAnalyticsConfig | null> | null = null;
let loadedGaId = '';

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `sess-${Date.now()}`;
  }
}

function getClientDevice(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function getUtmSource(): string | undefined {
  try {
    const params = new URLSearchParams(window.location.search);
    const source = params.get('utm_source') || params.get('ref');
    return source ? source.trim().slice(0, 60) : undefined;
  } catch {
    return undefined;
  }
}

function isDoNotTrackEnabled(): boolean {
  try {
    const dnt =
      navigator.doNotTrack ||
      (window as unknown as { doNotTrack?: string }).doNotTrack ||
      (navigator as unknown as { msDoNotTrack?: string }).msDoNotTrack;
    return dnt === '1' || dnt === 'yes';
  } catch {
    return false;
  }
}

function ensureGtagLoaded(measurementId: string): void {
  const cleanId = (measurementId || '').trim();
  if (!cleanId || loadedGaId === cleanId || typeof document === 'undefined') return;
  loadedGaId = cleanId;

  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
  window.gtag('js', new Date());
  window.gtag('config', cleanId, { send_page_view: false });

  const scriptId = 'kira-ga4-gtag';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanId)}`;
    document.head.appendChild(script);
  }
}

export async function initAnalyticsConfig(force = false): Promise<PublicAnalyticsConfig | null> {
  if (!force && cachedConfig) return cachedConfig;
  if (!force && configPromise) return configPromise;

  const envGaId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined) || '';

  configPromise = fetch('/api/analytics/config', {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const cfg = (await res.json()) as PublicAnalyticsConfig;
      cachedConfig = cfg;
      applySearchConsoleVerification(cfg.googleSiteVerification);
      const effectiveGa = cfg.gaMeasurementId || envGaId;
      if (cfg.trackingEnabled && effectiveGa && !isDoNotTrackEnabled()) {
        ensureGtagLoaded(effectiveGa);
      }
      return cfg;
    })
    .catch(() => {
      if (envGaId && !isDoNotTrackEnabled()) {
        ensureGtagLoaded(envGaId);
      }
      return null;
    })
    .finally(() => {
      configPromise = null;
    });

  return configPromise;
}

export interface TrackAnalyticsInput {
  type: AnalyticsEventType;
  path?: string;
  productId?: number;
  productName?: string;
  productSlug?: string;
  searchQuery?: string;
  resultsCount?: number;
  quantity?: number;
  valueNgn?: number;
  orderId?: number;
  paymentMethod?: string;
}

function forwardToGtag(input: TrackAnalyticsInput): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;

  switch (input.type) {
    case 'page_view':
      window.gtag('event', 'page_view', {
        page_path: input.path || window.location.pathname,
        page_title: document.title,
      });
      break;
    case 'search':
      window.gtag('event', 'search', {
        search_term: input.searchQuery || '',
      });
      break;
    case 'product_view':
      window.gtag('event', 'view_item', {
        currency: 'NGN',
        value: input.valueNgn || 0,
        items: [
          {
            item_id: String(input.productId || ''),
            item_name: input.productName || '',
          },
        ],
      });
      break;
    case 'add_to_cart':
      window.gtag('event', 'add_to_cart', {
        currency: 'NGN',
        value: input.valueNgn || 0,
        items: [
          {
            item_id: String(input.productId || ''),
            item_name: input.productName || '',
            quantity: input.quantity || 1,
          },
        ],
      });
      break;
    case 'begin_checkout':
      window.gtag('event', 'begin_checkout', {
        currency: 'NGN',
        value: input.valueNgn || 0,
      });
      break;
    case 'purchase':
      window.gtag('event', 'purchase', {
        transaction_id: String(input.orderId || ''),
        currency: 'NGN',
        value: input.valueNgn || 0,
      });
      break;
    case 'whatsapp_click':
      window.gtag('event', 'contact_concierge', {
        method: 'whatsapp',
        page_path: input.path || window.location.pathname,
      });
      break;
  }
}

export function trackAnalyticsEvent(input: TrackAnalyticsInput): void {
  if (typeof window === 'undefined') return;
  if (isDoNotTrackEnabled()) return;

  const currentPath = input.path || `${window.location.pathname}${window.location.search}`;
  if (currentPath.startsWith('/admin') || currentPath.startsWith('/integration-setup')) {
    return;
  }

  void initAnalyticsConfig().then((cfg) => {
    if (cfg && !cfg.trackingEnabled) return;
    forwardToGtag(input);
  });

  const payload = {
    ...input,
    path: currentPath,
    sessionId: getOrCreateSessionId(),
    referrer: document.referrer || undefined,
    utmSource: getUtmSource(),
    device: getClientDevice(),
  };

  try {
    void fetch('/api/analytics/event', {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(payload),
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt storefront interactions
  }
}

export function trackGtagPurchase(orderId: number, valueNgn: number, items?: Array<{ id: number; name: string; quantity: number; price: number }>): void {
  if (typeof window === 'undefined' || !orderId) return;
  if (isDoNotTrackEnabled()) return;
  const dedupeKey = `kira_gtag_purchase_${orderId}`;
  try {
    if (sessionStorage.getItem(dedupeKey)) return;
    sessionStorage.setItem(dedupeKey, '1');
  } catch {
    // ignore storage errors
  }

  void initAnalyticsConfig().then((cfg) => {
    if (cfg && !cfg.trackingEnabled) return;
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', 'purchase', {
      transaction_id: String(orderId),
      currency: 'NGN',
      value: valueNgn,
      ...(items?.length
        ? {
            items: items.map((item) => ({
              item_id: String(item.id),
              item_name: item.name,
              quantity: item.quantity,
              price: item.price,
            })),
          }
        : {}),
    });
  });
}
