import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AdminAnalyticsSnapshot,
  AnalyticsEventType,
  OrderRecord,
  PublicAnalyticsConfig,
} from '../../src/types/commerce';
import { getServerConfig } from '../config';
import { sanitizePlainText } from '../security';
import { convertCurrencyToNgn } from './currencyService';
import { listAdminOrders } from './orderService';
import { buildSitemapXml, resolveSeoBaseUrl } from './seoService';

interface StoredAnalyticsEvent {
  id: string;
  type: AnalyticsEventType;
  timestamp: string;
  sessionId: string;
  path: string;
  referrerHost?: string;
  utmSource?: string;
  device: 'mobile' | 'tablet' | 'desktop';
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

interface AnalyticsPersistenceState {
  config: PublicAnalyticsConfig;
  events: StoredAnalyticsEvent[];
}

const MAX_STORED_EVENTS = 4000;
const BOT_USER_AGENT_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|pinterest|ahrefs|semrush|lighthouse|pingdom|uptime/i;

function resolveStoragePath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'kira-analytics-store.json');
  }
  return path.resolve(process.cwd(), '.data', 'kira-analytics-store.json');
}

const DEFAULT_CONFIG: PublicAnalyticsConfig = {
  trackingEnabled: true,
  gaMeasurementId: sanitizePlainText(
    process.env.GA_MEASUREMENT_ID || process.env.VITE_GA_MEASUREMENT_ID || '',
    40
  ),
  googleSiteVerification: sanitizePlainText(process.env.GOOGLE_SITE_VERIFICATION || '', 160),
  updatedAt: new Date().toISOString(),
};

let state: AnalyticsPersistenceState = loadInitialState();
let persistTimer: NodeJS.Timeout | null = null;

function loadInitialState(): AnalyticsPersistenceState {
  try {
    const filePath = resolveStoragePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AnalyticsPersistenceState>;
      const envGa = sanitizePlainText(
        process.env.GA_MEASUREMENT_ID || process.env.VITE_GA_MEASUREMENT_ID || '',
        40
      );
      const envGsc = sanitizePlainText(process.env.GOOGLE_SITE_VERIFICATION || '', 160);
      return {
        config: {
          trackingEnabled: parsed.config?.trackingEnabled ?? true,
          gaMeasurementId: parsed.config?.gaMeasurementId || envGa || '',
          googleSiteVerification: parsed.config?.googleSiteVerification || envGsc || '',
          updatedAt: parsed.config?.updatedAt || new Date().toISOString(),
        },
        events: Array.isArray(parsed.events) ? parsed.events.slice(-MAX_STORED_EVENTS) : [],
      };
    }
  } catch {
    // Fallback cleanly to in-memory store
  }

  return {
    config: { ...DEFAULT_CONFIG },
    events: [],
  };
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const filePath = resolveStoragePath();
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(state), 'utf8');
    } catch {
      // Ignore read-only filesystem errors in serverless runtimes
    }
  }, 1500);
}

export function isBotUserAgent(ua: string | undefined): boolean {
  if (!ua) return false;
  return BOT_USER_AGENT_RE.test(ua);
}

export function detectDeviceFromUserAgent(
  ua: string | undefined,
  hint?: string
): 'mobile' | 'tablet' | 'desktop' {
  if (hint === 'mobile' || hint === 'tablet' || hint === 'desktop') return hint;
  if (!ua) return 'desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function extractReferrerHost(rawReferrer: string | undefined): string {
  if (!rawReferrer) return '';
  try {
    const parsed = new URL(rawReferrer);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('kirasecretskincare1.com') || host === 'localhost' || host === '127.0.0.1') {
      return '';
    }
    return sanitizePlainText(host, 80);
  } catch {
    return '';
  }
}

export function normalizeGaMeasurementId(raw: string | undefined): string {
  const cleaned = sanitizePlainText(raw || '', 40).toUpperCase();
  if (!cleaned) return '';
  if (/^(G|GT|AW|UA)-[A-Z0-9-]+$/i.test(cleaned)) {
    return cleaned;
  }
  return cleaned;
}

export function normalizeGoogleVerificationToken(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/content=["']([^"']+)["']/i);
  const token = match ? match[1].trim() : trimmed;
  return sanitizePlainText(token, 140);
}

export function getPublicAnalyticsConfig(): PublicAnalyticsConfig {
  return { ...state.config };
}

export function updateAnalyticsConfiguration(input: {
  trackingEnabled?: boolean;
  gaMeasurementId?: string;
  googleSiteVerification?: string;
}): PublicAnalyticsConfig {
  const next: PublicAnalyticsConfig = {
    trackingEnabled:
      typeof input.trackingEnabled === 'boolean'
        ? input.trackingEnabled
        : state.config.trackingEnabled,
    gaMeasurementId:
      input.gaMeasurementId !== undefined
        ? normalizeGaMeasurementId(input.gaMeasurementId)
        : state.config.gaMeasurementId,
    googleSiteVerification:
      input.googleSiteVerification !== undefined
        ? normalizeGoogleVerificationToken(input.googleSiteVerification)
        : state.config.googleSiteVerification,
    updatedAt: new Date().toISOString(),
  };

  state.config = next;
  schedulePersist();
  return { ...next };
}

export interface RecordAnalyticsEventInput {
  type: AnalyticsEventType;
  sessionId?: string;
  path?: string;
  referrer?: string;
  utmSource?: string;
  device?: 'mobile' | 'tablet' | 'desktop';
  userAgent?: string;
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

export function recordAnalyticsEvent(input: RecordAnalyticsEventInput): { accepted: boolean } {
  if (!state.config.trackingEnabled) {
    return { accepted: false };
  }
  if (isBotUserAgent(input.userAgent)) {
    return { accepted: false };
  }

  const allowedTypes: Set<AnalyticsEventType> = new Set([
    'page_view',
    'search',
    'product_view',
    'add_to_cart',
    'begin_checkout',
    'purchase',
    'whatsapp_click',
  ]);
  if (!allowedTypes.has(input.type)) {
    return { accepted: false };
  }

  const cleanPath = sanitizePlainText(input.path || '/', 200).split('#')[0] || '/';
  // Skip recording admin console pageviews as customer storefront analytics
  if (cleanPath.startsWith('/admin') || cleanPath.startsWith('/integration-setup')) {
    return { accepted: false };
  }

  const cleanSearch = sanitizePlainText(input.searchQuery || '', 120).toLowerCase();
  const cleanSession = sanitizePlainText(input.sessionId || 'anon', 64) || 'anon';

  // Deduplicate immediate duplicate search or page_view events within 4 seconds per session
  const nowMs = Date.now();
  const recent = state.events[state.events.length - 1];
  if (
    recent &&
    recent.sessionId === cleanSession &&
    recent.type === input.type &&
    recent.path === cleanPath &&
    (recent.searchQuery || '') === cleanSearch &&
    (recent.productId || 0) === (Number(input.productId) || 0) &&
    nowMs - Date.parse(recent.timestamp) < 4000
  ) {
    return { accepted: false };
  }

  const event: StoredAnalyticsEvent = {
    id: `${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
    type: input.type,
    timestamp: new Date(nowMs).toISOString(),
    sessionId: cleanSession,
    path: cleanPath,
    referrerHost: extractReferrerHost(input.referrer),
    utmSource: sanitizePlainText(input.utmSource || '', 60) || undefined,
    device: detectDeviceFromUserAgent(input.userAgent, input.device),
    ...(input.productId ? { productId: Number(input.productId) } : {}),
    ...(input.productName ? { productName: sanitizePlainText(input.productName, 160) } : {}),
    ...(input.productSlug ? { productSlug: sanitizePlainText(input.productSlug, 160) } : {}),
    ...(cleanSearch ? { searchQuery: cleanSearch } : {}),
    ...(typeof input.resultsCount === 'number' && Number.isFinite(input.resultsCount)
      ? { resultsCount: Math.max(0, Math.round(input.resultsCount)) }
      : {}),
    ...(typeof input.quantity === 'number' && Number.isFinite(input.quantity)
      ? { quantity: Math.max(1, Math.round(input.quantity)) }
      : {}),
    ...(typeof input.valueNgn === 'number' && Number.isFinite(input.valueNgn)
      ? { valueNgn: Math.max(0, Math.round(input.valueNgn)) }
      : {}),
    ...(input.orderId ? { orderId: Number(input.orderId) } : {}),
    ...(input.paymentMethod ? { paymentMethod: sanitizePlainText(input.paymentMethod, 60) } : {}),
  };

  state.events.push(event);
  if (state.events.length > MAX_STORED_EVENTS) {
    state.events = state.events.slice(-MAX_STORED_EVENTS);
  }
  schedulePersist();
  return { accepted: true };
}

export function getPopularTrackedQueries(limit = 6): string[] {
  const counts = new Map<string, { count: number; hasResults: boolean }>();
  for (const ev of state.events) {
    if (ev.type === 'search' && ev.searchQuery && ev.searchQuery.length >= 2) {
      const prev = counts.get(ev.searchQuery) || { count: 0, hasResults: false };
      counts.set(ev.searchQuery, {
        count: prev.count + 1,
        hasResults: prev.hasResults || (ev.resultsCount ?? 1) > 0,
      });
    }
  }
  return Array.from(counts.entries())
    .filter(([, meta]) => meta.hasResults)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limit)
    .map(([query]) => query);
}

export async function getAdminAnalyticsSnapshot(rawDays = 7): Promise<AdminAnalyticsSnapshot> {
  const rangeDays = rawDays >= 20 ? 30 : 7;
  const now = new Date();
  const cutoffMs = now.getTime() - rangeDays * 24 * 60 * 60 * 1000;

  const [ordersRes, sitemapInfo] = await Promise.all([
    listAdminOrders().catch(() => ({ orders: [] as OrderRecord[], source: 'storefront-ledger' as const })),
    buildSitemapXml().catch(() => ({ xml: '', urlCount: 10 })),
  ]);

  const windowEvents = state.events.filter((ev) => Date.parse(ev.timestamp) >= cutoffMs);

  let pageViews = 0;
  let productViews = 0;
  let searches = 0;
  let zeroResultSearches = 0;
  let addToCarts = 0;
  let checkoutsStarted = 0;
  let purchases = 0;
  let trackedRevenueNgn = 0;
  let whatsappClicks = 0;

  const sessions = new Set<string>();
  const pageMap = new Map<string, { views: number; sessions: Set<string> }>();
  const searchMap = new Map<
    string,
    { count: number; totalResults: number; zeroCount: number; lastAt: string }
  >();
  const productMap = new Map<
    number,
    { productId: number; name: string; slug: string; views: number; addToCarts: number }
  >();
  const referrerMap = new Map<string, number>();
  const deviceBreakdown = { mobile: 0, tablet: 0, desktop: 0 };

  // Build daily buckets
  const dayBuckets = new Map<
    string,
    {
      date: string;
      label: string;
      pageViews: number;
      searches: number;
      addToCarts: number;
      orders: number;
      revenueNgn: number;
    }
  >();

  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const isoDay = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dayBuckets.set(isoDay, {
      date: isoDay,
      label,
      pageViews: 0,
      searches: 0,
      addToCarts: 0,
      orders: 0,
      revenueNgn: 0,
    });
  }

  const sessionDeviceSeen = new Set<string>();

  for (const ev of windowEvents) {
    sessions.add(ev.sessionId);
    const isoDay = ev.timestamp.slice(0, 10);
    const dayBucket = dayBuckets.get(isoDay);

    if (!sessionDeviceSeen.has(ev.sessionId)) {
      sessionDeviceSeen.add(ev.sessionId);
      deviceBreakdown[ev.device] += 1;
      const source = ev.utmSource || ev.referrerHost || 'Direct / Type-in';
      referrerMap.set(source, (referrerMap.get(source) || 0) + 1);
    }

    if (ev.type === 'page_view') {
      pageViews += 1;
      if (dayBucket) dayBucket.pageViews += 1;
      const cleanRoute = ev.path.split('?')[0] || '/';
      const entry = pageMap.get(cleanRoute) || { views: 0, sessions: new Set<string>() };
      entry.views += 1;
      entry.sessions.add(ev.sessionId);
      pageMap.set(cleanRoute, entry);
    } else if (ev.type === 'product_view') {
      productViews += 1;
      if (ev.productId) {
        const existing = productMap.get(ev.productId) || {
          productId: ev.productId,
          name: ev.productName || `Product #${ev.productId}`,
          slug: ev.productSlug || String(ev.productId),
          views: 0,
          addToCarts: 0,
        };
        existing.views += 1;
        if (ev.productName) existing.name = ev.productName;
        if (ev.productSlug) existing.slug = ev.productSlug;
        productMap.set(ev.productId, existing);
      }
    } else if (ev.type === 'search') {
      searches += 1;
      if (dayBucket) dayBucket.searches += 1;
      const hits = ev.resultsCount ?? 0;
      if (hits === 0) zeroResultSearches += 1;
      if (ev.searchQuery) {
        const prev = searchMap.get(ev.searchQuery) || {
          count: 0,
          totalResults: 0,
          zeroCount: 0,
          lastAt: ev.timestamp,
        };
        prev.count += 1;
        prev.totalResults += hits;
        if (hits === 0) prev.zeroCount += 1;
        if (ev.timestamp > prev.lastAt) prev.lastAt = ev.timestamp;
        searchMap.set(ev.searchQuery, prev);
      }
    } else if (ev.type === 'add_to_cart') {
      addToCarts += 1;
      if (dayBucket) dayBucket.addToCarts += 1;
      if (ev.productId) {
        const existing = productMap.get(ev.productId) || {
          productId: ev.productId,
          name: ev.productName || `Product #${ev.productId}`,
          slug: ev.productSlug || String(ev.productId),
          views: 0,
          addToCarts: 0,
        };
        existing.addToCarts += ev.quantity || 1;
        if (ev.productName) existing.name = ev.productName;
        if (ev.productSlug) existing.slug = ev.productSlug;
        productMap.set(ev.productId, existing);
      }
    } else if (ev.type === 'begin_checkout') {
      checkoutsStarted += 1;
    } else if (ev.type === 'purchase') {
      purchases += 1;
      trackedRevenueNgn += ev.valueNgn || 0;
      if (dayBucket) {
        dayBucket.orders += 1;
        dayBucket.revenueNgn += ev.valueNgn || 0;
      }
    } else if (ev.type === 'whatsapp_click') {
      whatsappClicks += 1;
    }
  }

  // Merge real WooCommerce / ledger orders into order volume & payment mix
  const validOrders = ordersRes.orders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      o.status !== 'refunded' &&
      o.status !== 'failed' &&
      Date.parse(o.date_created) >= cutoffMs
  );

  const wooOrdersCount = validOrders.length;
  const validTotalsNgn = await Promise.all(
    validOrders.map((o) => convertCurrencyToNgn(Number(o.total) || 0, o.currency))
  );
  const wooRevenueNgn = validTotalsNgn.reduce((sum, v) => sum + v, 0);
  const effectiveOrdersCount = Math.max(purchases, wooOrdersCount);
  const effectiveRevenueNgn = Math.max(trackedRevenueNgn, wooRevenueNgn);
  const averageOrderValueNgn =
    effectiveOrdersCount > 0 ? Math.round(effectiveRevenueNgn / effectiveOrdersCount) : 0;

  // Populate daily order metrics from real orders when tracked purchase events weren't fired (e.g. direct/API orders)
  validOrders.forEach((ord, idx) => {
    const isoDay = new Date(ord.date_created).toISOString().slice(0, 10);
    const bucket = dayBuckets.get(isoDay);
    if (bucket && bucket.orders === 0) {
      bucket.orders += 1;
      bucket.revenueNgn += validTotalsNgn[idx] || 0;
    }
  });

  const paymentMixMap = new Map<string, { orders: number; revenueNgn: number }>();
  const mixOrders = ordersRes.orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'refunded'
  );
  const mixTotalsNgn = await Promise.all(
    mixOrders.map((o) => convertCurrencyToNgn(Number(o.total) || 0, o.currency))
  );
  mixOrders.forEach((ord, idx) => {
    const label = ord.payment_method_title || ord.payment_method || 'Other';
    const prev = paymentMixMap.get(label) || { orders: 0, revenueNgn: 0 };
    prev.orders += 1;
    prev.revenueNgn += mixTotalsNgn[idx] || 0;
    paymentMixMap.set(label, prev);
  });

  const topFunnelAnchor = Math.max(1, pageViews, productViews, addToCarts, effectiveOrdersCount);
  const funnel = [
    {
      stage: 'Storefront Visits',
      count: pageViews,
      pctOfTop: pageViews > 0 ? 100 : 0,
    },
    {
      stage: 'Product Views',
      count: productViews,
      pctOfTop: Math.min(100, Math.round((productViews / topFunnelAnchor) * 100)),
    },
    {
      stage: 'Added to Cart',
      count: addToCarts,
      pctOfTop: Math.min(100, Math.round((addToCarts / topFunnelAnchor) * 100)),
    },
    {
      stage: 'Checkout Started',
      count: checkoutsStarted,
      pctOfTop: Math.min(100, Math.round((checkoutsStarted / topFunnelAnchor) * 100)),
    },
    {
      stage: 'Completed Orders',
      count: effectiveOrdersCount,
      pctOfTop: Math.min(100, Math.round((effectiveOrdersCount / topFunnelAnchor) * 100)),
    },
  ];

  const conversionBase = Math.max(sessions.size, pageViews, effectiveOrdersCount);
  const conversionRatePct =
    conversionBase > 0 && effectiveOrdersCount > 0
      ? Number(((effectiveOrdersCount / conversionBase) * 100).toFixed(2))
      : 0;

  const cfg = getServerConfig();

  return {
    generatedAt: now.toISOString(),
    rangeDays,
    config: getPublicAnalyticsConfig(),
    summary: {
      pageViews,
      uniqueSessions: sessions.size,
      productViews,
      searches,
      zeroResultSearches,
      addToCarts,
      checkoutsStarted,
      purchases: effectiveOrdersCount,
      trackedRevenueNgn,
      wooOrdersCount,
      wooRevenueNgn,
      averageOrderValueNgn,
      conversionRatePct,
      whatsappClicks,
    },
    funnel,
    dailySeries: Array.from(dayBuckets.values()),
    topPages: Array.from(pageMap.entries())
      .map(([p, info]) => ({ path: p, views: info.views, uniqueSessions: info.sessions.size }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 8),
    topSearches: Array.from(searchMap.entries())
      .map(([query, info]) => ({
        query,
        count: info.count,
        avgResults: Math.round(info.totalResults / Math.max(1, info.count)),
        zeroResultCount: info.zeroCount,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    zeroResultQueries: Array.from(searchMap.entries())
      .filter(([, info]) => info.zeroCount > 0)
      .map(([query, info]) => ({
        query,
        count: info.zeroCount,
        lastSearchedAt: info.lastAt,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    topProducts: Array.from(productMap.values())
      .sort((a, b) => b.addToCarts * 3 + b.views - (a.addToCarts * 3 + a.views))
      .slice(0, 8),
    topReferrers: Array.from(referrerMap.entries())
      .map(([source, visits]) => ({ source, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8),
    deviceBreakdown,
    paymentChannelMix: Array.from(paymentMixMap.entries())
      .map(([method, info]) => ({ method, orders: info.orders, revenueNgn: info.revenueNgn }))
      .sort((a, b) => b.revenueNgn - a.revenueNgn)
      .slice(0, 6),
    seoHealth: {
      siteUrl: resolveSeoBaseUrl() || cfg.siteUrl,
      sitemapUrlCount: sitemapInfo.urlCount,
      robotsConfigured: true,
      openSearchConfigured: true,
      googleVerificationConfigured: Boolean(state.config.googleSiteVerification),
      gaConfigured: Boolean(state.config.gaMeasurementId),
    },
  };
}
