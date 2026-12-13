import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { catalogCache } from '../cache';
import { getServerConfig, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { fetchWithTimeout, isWooRestAuthOrPermissionError, wooRestRequest } from '../httpClient';
import { sanitizeEmail, sanitizePlainText } from '../security';
import type { OrderRecord } from '../../src/types/commerce';
import { listAdminOrders, mapOrder, type WooRawOrder } from './orderService';
import { listProducts } from './productService';
import { listReviews } from './reviewService';

export interface ReviewOutreachConfig {
  enabled: boolean;
  intervalHours: number;
  minDaysAfterOrder: number;
  couponDiscountPercent: number;
  couponExpiryDays: number;
  couponPrefix: string;
  emailSubject: string;
}

export interface ReviewOutreachSentRecord {
  id: string;
  orderId: number;
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  productId: number;
  productName: string;
  sentAt: string;
  transport: 'resend-api' | 'wordpress-cusrev' | 'none';
  status: 'sent' | 'failed';
  error?: string;
}

export interface IssuedReviewCoupon {
  code: string;
  email: string;
  orderId?: number;
  reviewId?: number;
  discountPercent: number;
  expiresAt: string;
  createdAt: string;
  syncedToWoo: boolean;
}

export interface ReviewOutreachRunSummary {
  triggeredBy: 'manual' | 'scheduled';
  ranAt: string;
  eligibleCount: number;
  sentCount: number;
  skippedAlreadySent: number;
  skippedAlreadyReviewed: number;
  failedCount: number;
  blockedReason?: string;
}

export interface EligibleVerifiedCustomer {
  orderId: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  productId: number;
  productName: string;
  productUrl: string;
  orderDate: string;
  orderStatus: string;
}

export interface WordPressReviewPluginDiagnostics {
  checkedAt: string;
  storeUrl: string;
  requiredPluginInstalled: boolean;
  matchedReviewPlugin: string | null;
  recommendedPlugin: {
    name: string;
    slug: string;
    installLocation: string;
    reason: string;
    alternatives: string[];
  };
  detectedPlugins: string[];
  wpMailSmtpDetected: boolean;
  klaviyoDetected: boolean;
  wooRestOrdersAccessible: boolean;
  wooRestError?: string;
  resendConfigured: boolean;
  emailTransportAvailable: 'wordpress-cusrev' | 'resend-api' | 'none';
}

interface ReviewOutreachPersistedState {
  config: ReviewOutreachConfig;
  sentOutreach: ReviewOutreachSentRecord[];
  issuedCoupons: IssuedReviewCoupon[];
  lastRunAt: string | null;
  lastRunSummary: ReviewOutreachRunSummary | null;
}

const DEFAULT_CONFIG: ReviewOutreachConfig = {
  enabled: true,
  intervalHours: 24,
  minDaysAfterOrder: 0,
  couponDiscountPercent: 10,
  couponExpiryDays: 30,
  couponPrefix: 'KIRA-REV',
  emailSubject: 'Share your Kira Secret Skincare review & stand a chance to get a 10% coupon',
};

const STATE_FILE = path.resolve(process.cwd(), '.data/review-outreach-state.json');

let stateCache: ReviewOutreachPersistedState = loadPersistedState();
let runInFlight: Promise<ReviewOutreachRunSummary> | null = null;
let schedulerStarted = false;

function loadPersistedState(): ReviewOutreachPersistedState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<ReviewOutreachPersistedState>;
      return {
        config: {
          ...DEFAULT_CONFIG,
          ...(parsed.config || {}),
        },
        sentOutreach: Array.isArray(parsed.sentOutreach) ? parsed.sentOutreach.slice(-500) : [],
        issuedCoupons: Array.isArray(parsed.issuedCoupons) ? parsed.issuedCoupons.slice(-500) : [],
        lastRunAt: typeof parsed.lastRunAt === 'string' ? parsed.lastRunAt : null,
        lastRunSummary: parsed.lastRunSummary || null,
      };
    }
  } catch {
    // ignore corrupt/missing state file
  }
  return {
    config: { ...DEFAULT_CONFIG },
    sentOutreach: [],
    issuedCoupons: [],
    lastRunAt: null,
    lastRunSummary: null,
  };
}

function persistState(): void {
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(stateCache, null, 2), 'utf8');
  } catch {
    // ignore disk persistence failures in read-only environments
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getResendConfig(): { apiKey: string; fromEmail: string } {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail =
    (process.env.RESEND_FROM_EMAIL || '').trim() || 'Kira Secret Skincare <onboarding@resend.dev>';
  return { apiKey, fromEmail };
}

export async function inspectWordPressReviewPlugins(
  forceRefresh = false
): Promise<WordPressReviewPluginDiagnostics> {
  const cacheKey = 'review-outreach:wp-plugin-check';
  if (!forceRefresh) {
    const cached = catalogCache.get<WordPressReviewPluginDiagnostics>(cacheKey);
    if (cached) return cached;
  }

  const cfg = getServerConfig();
  const storeUrl = cfg.woo.storeUrl || '';
  const detectedSet = new Set<string>();
  const namespaces: string[] = [];
  const routes: string[] = [];

  if (isWooStoreConfigured(cfg)) {
    try {
      const [wpJsonResp, htmlResp] = await Promise.all([
        fetchWithTimeout(`${storeUrl}/wp-json/`, { method: 'GET' }, 8000).catch(() => null),
        fetchWithTimeout(`${storeUrl}/`, { method: 'GET', headers: { Accept: 'text/html' } }, 8000).catch(
          () => null
        ),
      ]);

      if (wpJsonResp?.ok) {
        const j = (await wpJsonResp.json()) as {
          namespaces?: string[];
          routes?: Record<string, unknown>;
        };
        if (Array.isArray(j.namespaces)) namespaces.push(...j.namespaces);
        if (j.routes && typeof j.routes === 'object') routes.push(...Object.keys(j.routes));
      }

      if (htmlResp?.ok) {
        const html = await htmlResp.text();
        const re = /wp-content\/plugins\/([^\/'"?#]+)/gi;
        let match: RegExpExecArray | null;
        while ((match = re.exec(html)) !== null) {
          if (match[1] && match[1] !== '*') {
            detectedSet.add(match[1].toLowerCase());
          }
        }
      }
    } catch {
      // ignore probe failure
    }
  }

  const wpMailSmtpDetected =
    namespaces.some((n) => n.toLowerCase().includes('wp-mail-smtp')) ||
    detectedSet.has('wp-mail-smtp');
  if (wpMailSmtpDetected) detectedSet.add('wp-mail-smtp');

  const klaviyoDetected =
    namespaces.some((n) => n.toLowerCase().includes('klaviyo')) || detectedSet.has('klaviyo');
  if (klaviyoDetected) detectedSet.add('klaviyo');

  if (namespaces.some((n) => n.startsWith('wc/'))) detectedSet.add('woocommerce');
  if (namespaces.some((n) => n.includes('yaycurrency'))) detectedSet.add('yaycurrency');
  if (namespaces.some((n) => n.includes('flexible-shipping'))) detectedSet.add('flexible-shipping');
  if (namespaces.some((n) => n.includes('jetpack'))) detectedSet.add('jetpack');

  const combinedText = `${namespaces.join(' ')} ${routes.join(' ')} ${Array.from(detectedSet).join(' ')}`.toLowerCase();

  let matchedReviewPlugin: string | null = null;
  if (/\b(cusrev|ivole|customer-reviews-woocommerce)\b/.test(combinedText)) {
    matchedReviewPlugin = 'Customer Reviews for WooCommerce (CusRev)';
  } else if (/yith.*review.*discount|ywrd/.test(combinedText)) {
    matchedReviewPlugin = 'YITH WooCommerce Review For Discounts';
  } else if (/automatewoo/.test(combinedText)) {
    matchedReviewPlugin = 'AutomateWoo';
  } else if (/judgeme|judge\.me/.test(combinedText)) {
    matchedReviewPlugin = 'Judge.me Product Reviews for WooCommerce';
  }

  let wooRestOrdersAccessible = false;
  let wooRestError: string | undefined;
  if (isWooRestConfigured(cfg)) {
    try {
      await wooRestRequest<unknown[]>('orders', { query: { per_page: 1 } });
      wooRestOrdersAccessible = true;
    } catch (err) {
      wooRestOrdersAccessible = false;
      wooRestError =
        err instanceof Error ? err.message : 'Unable to authenticate with WooCommerce REST API.';
    }
  } else {
    wooRestError = 'WooCommerce REST Consumer Key/Secret are not configured.';
  }

  const resendConfigured = Boolean(getResendConfig().apiKey);
  const emailTransportAvailable: WordPressReviewPluginDiagnostics['emailTransportAvailable'] =
    resendConfigured
      ? 'resend-api'
      : matchedReviewPlugin
        ? 'wordpress-cusrev'
        : 'none';

  const result: WordPressReviewPluginDiagnostics = {
    checkedAt: new Date().toISOString(),
    storeUrl,
    requiredPluginInstalled: Boolean(matchedReviewPlugin),
    matchedReviewPlugin,
    recommendedPlugin: {
      name: 'Customer Reviews for WooCommerce (CusRev)',
      slug: 'customer-reviews-woocommerce',
      installLocation: 'WordPress Admin → Plugins → Add New → search "Customer Reviews for WooCommerce"',
      reason:
        'Automatically emails verified customers after completed orders to collect verified product reviews and rewards reviewers with a WooCommerce discount coupon (works alongside WP Mail SMTP already installed on your site).',
      alternatives: [
        'YITH WooCommerce Review For Discounts',
        'AutomateWoo (Follow-up Emails + Review Incentives)',
      ],
    },
    detectedPlugins: Array.from(detectedSet).sort(),
    wpMailSmtpDetected,
    klaviyoDetected,
    wooRestOrdersAccessible,
    wooRestError,
    resendConfigured,
    emailTransportAvailable,
  };

  catalogCache.set(cacheKey, result, 1000 * 60 * 5);
  return result;
}

async function fetchVerifiedCustomerOrders(): Promise<OrderRecord[]> {
  const byId = new Map<number, OrderRecord>();

  if (isWooRestConfigured()) {
    try {
      for (let page = 1; page <= 5; page += 1) {
        const { data, headers } = await wooRestRequest<WooRawOrder[]>('orders', {
          query: {
            status: 'completed,processing',
            per_page: 50,
            page,
            orderby: 'date',
            order: 'desc',
          },
        });
        for (const raw of data) {
          byId.set(raw.id, mapOrder(raw));
        }
        const totalPages = Number(headers.get('x-wp-totalpages') || 1);
        if (data.length < 50 || page >= totalPages) break;
      }
    } catch (err) {
      if (!isWooRestAuthOrPermissionError(err)) {
        // continue to ledger merge below
      }
    }
  }

  const ledger = await listAdminOrders({ status: 'all' }).catch(() => ({
    orders: [] as OrderRecord[],
  }));
  for (const order of ledger.orders) {
    const status = (order.status || '').toLowerCase();
    if ((status === 'completed' || status === 'processing') && !byId.has(order.id)) {
      byId.set(order.id, order);
    }
  }

  return Array.from(byId.values());
}

export async function scanEligibleVerifiedCustomers(): Promise<{
  totalVerifiedOrders: number;
  eligible: EligibleVerifiedCustomer[];
  skippedAlreadySent: number;
  skippedAlreadyReviewed: number;
}> {
  const cfg = getServerConfig();
  const siteUrl = (cfg.siteUrl || 'https://kirasecretskincare1.com').replace(/\/+$/, '');
  const [orders, existingReviews, productsRes] = await Promise.all([
    fetchVerifiedCustomerOrders(),
    listReviews().catch(() => []),
    listProducts({ perPage: 100 }).catch(() => ({ products: [] })),
  ]);

  const slugByProductId = new Map<number, string>();
  for (const p of productsRes.products) {
    if (p.id && p.slug) slugByProductId.set(p.id, p.slug);
  }

  const sentKeys = new Set(
    stateCache.sentOutreach
      .filter((s) => s.status === 'sent')
      .map((s) => `${s.orderId}:${s.customerEmail.toLowerCase()}`)
  );

  const reviewedKeys = new Set<string>();
  for (const rev of existingReviews) {
    const reviewerKey = (rev.reviewer || '').trim().toLowerCase();
    if (reviewerKey) {
      reviewedKeys.add(`${rev.product_id}:${reviewerKey}`);
    }
    if (rev.reviewer_email) {
      reviewedKeys.add(`${rev.product_id}:${rev.reviewer_email.trim().toLowerCase()}`);
    }
  }

  const minAgeMs = Math.max(0, stateCache.config.minDaysAfterOrder) * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  const eligible: EligibleVerifiedCustomer[] = [];
  const seenEmailProduct = new Set<string>();
  let skippedAlreadySent = 0;
  let skippedAlreadyReviewed = 0;

  for (const order of orders) {
    const email = sanitizeEmail(order.billing?.email);
    if (!email) continue;

    const orderCreatedMs = new Date(order.date_created).getTime();
    if (Number.isFinite(orderCreatedMs) && minAgeMs > 0 && nowMs - orderCreatedMs < minAgeMs) {
      continue;
    }

    const firstItem = order.line_items?.[0];
    if (!firstItem || !firstItem.product_id) continue;

    if (sentKeys.has(`${order.id}:${email}`)) {
      skippedAlreadySent += 1;
      continue;
    }

    const fullName =
      [order.billing?.first_name, order.billing?.last_name]
        .map((p) => sanitizePlainText(p || '', 60))
        .filter(Boolean)
        .join(' ') || 'Valued Customer';
    const emailPrefix = email.split('@')[0] || '';

    if (
      reviewedKeys.has(`${firstItem.product_id}:${email}`) ||
      reviewedKeys.has(`${firstItem.product_id}:${fullName.toLowerCase()}`) ||
      (emailPrefix && reviewedKeys.has(`${firstItem.product_id}:${emailPrefix}`))
    ) {
      skippedAlreadyReviewed += 1;
      continue;
    }

    const dedupKey = `${email}:${firstItem.product_id}`;
    if (seenEmailProduct.has(dedupKey)) continue;
    seenEmailProduct.add(dedupKey);

    const slug = slugByProductId.get(firstItem.product_id);
    const productUrl = slug
      ? `${siteUrl}/product/${encodeURIComponent(slug)}#reviews`
      : `${siteUrl}/shop`;

    eligible.push({
      orderId: order.id,
      orderNumber: order.number || String(order.id),
      customerName: fullName,
      customerEmail: email,
      productId: firstItem.product_id,
      productName: sanitizePlainText(firstItem.name || 'Kira Secret Skincare Formulation', 160),
      productUrl,
      orderDate: order.date_created,
      orderStatus: order.status,
    });
  }

  return {
    totalVerifiedOrders: orders.length,
    eligible,
    skippedAlreadySent,
    skippedAlreadyReviewed,
  };
}

async function sendOutreachEmailViaResend(params: {
  toEmail: string;
  customerName: string;
  productName: string;
  productUrl: string;
  orderNumber: string;
  discountPercent: number;
  subject: string;
}): Promise<void> {
  const { apiKey, fromEmail } = getResendConfig();
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured.');
  }

  const safeName = escapeHtml(params.customerName);
  const safeProduct = escapeHtml(params.productName);
  const safeOrder = escapeHtml(params.orderNumber);
  const safeUrl = escapeHtml(params.productUrl);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #172337; line-height: 1.6;">
      <p style="font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #2370F4; font-weight: 600;">Kira Secret Skincare</p>
      <h2 style="margin: 8px 0 16px; font-size: 22px; color: #172337;">Thank you for your verified order #${safeOrder}</h2>
      <p>Hi ${safeName},</p>
      <p>We hope you are enjoying your <strong>${safeProduct}</strong>! As a verified customer, your honest feedback helps others choose the right skincare routine.</p>
      <p>Submit a verified product review and <strong>stand a chance to receive a ${params.discountPercent}% thank-you discount coupon</strong> on your next Kira Secret Skincare order.</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; background-color: #2370F4; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 6px; font-weight: 600; font-size: 14px;">Submit Your Review</a>
      </p>
      <p style="font-size: 12px; color: #526075;">Use the same billing email address when submitting your review so our system can verify your purchase and issue your reward coupon.</p>
    </div>
  `.trim();

  const text = [
    `Hi ${params.customerName},`,
    '',
    `Thank you for your verified Kira Secret Skincare order #${params.orderNumber} (${params.productName}).`,
    `Share your review and stand a chance to get a ${params.discountPercent}% coupon for your next order:`,
    params.productUrl,
  ].join('\n');

  const resp = await fetchWithTimeout(
    'https://api.resend.com/emails',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.toEmail],
        subject: params.subject,
        html,
        text,
      }),
    },
    10000
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Email delivery failed (HTTP ${resp.status}): ${errText.slice(0, 140)}`);
  }
}

export async function runReviewOutreachAgent(
  triggeredBy: 'manual' | 'scheduled' = 'manual'
): Promise<ReviewOutreachRunSummary> {
  if (runInFlight) {
    return runInFlight;
  }

  runInFlight = (async () => {
    const [diagnostics, scan] = await Promise.all([
      inspectWordPressReviewPlugins(triggeredBy === 'manual'),
      scanEligibleVerifiedCustomers(),
    ]);

    const ranAt = new Date().toISOString();

    if (!diagnostics.resendConfigured) {
      const reasons: string[] = [];
      if (diagnostics.requiredPluginInstalled) {
        reasons.push(
          `WordPress plugin "${diagnostics.matchedReviewPlugin}" is installed and active — send review reminders & coupons directly in WordPress Admin (Reviews → Settings & WooCommerce → Orders → Bulk actions → "Send review reminder"), or add RESEND_API_KEY in server secrets for storefront-dispatched emails.`
        );
      } else {
        reasons.push(
          `Required WordPress plugin "${diagnostics.recommendedPlugin.name}" is not installed on ${diagnostics.storeUrl || 'WordPress'}.`
        );
      }
      if (!diagnostics.wooRestOrdersAccessible) {
        reasons.push(
          `WooCommerce REST API read/write keys are not active (${diagnostics.wooRestError || 'missing credentials'}), so historical orders from WordPress cannot be queried by the storefront.`
        );
      }

      const summary: ReviewOutreachRunSummary = {
        triggeredBy,
        ranAt,
        eligibleCount: scan.eligible.length,
        sentCount: 0,
        skippedAlreadySent: scan.skippedAlreadySent,
        skippedAlreadyReviewed: scan.skippedAlreadyReviewed,
        failedCount: 0,
        blockedReason: reasons.join(' '),
      };
      stateCache.lastRunAt = ranAt;
      stateCache.lastRunSummary = summary;
      persistState();
      return summary;
    }

    let sentCount = 0;
    let failedCount = 0;

    for (const candidate of scan.eligible) {
      try {
        await sendOutreachEmailViaResend({
          toEmail: candidate.customerEmail,
          customerName: candidate.customerName,
          productName: candidate.productName,
          productUrl: candidate.productUrl,
          orderNumber: candidate.orderNumber,
          discountPercent: stateCache.config.couponDiscountPercent,
          subject: stateCache.config.emailSubject,
        });
        stateCache.sentOutreach.unshift({
          id: `out-${candidate.orderId}-${Date.now()}`,
          orderId: candidate.orderId,
          orderNumber: candidate.orderNumber,
          customerEmail: candidate.customerEmail,
          customerName: candidate.customerName,
          productId: candidate.productId,
          productName: candidate.productName,
          sentAt: new Date().toISOString(),
          transport: diagnostics.resendConfigured ? 'resend-api' : 'wordpress-cusrev',
          status: 'sent',
        });
        sentCount += 1;
      } catch (err) {
        stateCache.sentOutreach.unshift({
          id: `out-${candidate.orderId}-${Date.now()}`,
          orderId: candidate.orderId,
          orderNumber: candidate.orderNumber,
          customerEmail: candidate.customerEmail,
          customerName: candidate.customerName,
          productId: candidate.productId,
          productName: candidate.productName,
          sentAt: new Date().toISOString(),
          transport: diagnostics.resendConfigured ? 'resend-api' : 'none',
          status: 'failed',
          error: err instanceof Error ? err.message : 'Email dispatch failed',
        });
        failedCount += 1;
      }
    }

    stateCache.sentOutreach = stateCache.sentOutreach.slice(0, 500);
    const summary: ReviewOutreachRunSummary = {
      triggeredBy,
      ranAt,
      eligibleCount: scan.eligible.length,
      sentCount,
      skippedAlreadySent: scan.skippedAlreadySent,
      skippedAlreadyReviewed: scan.skippedAlreadyReviewed,
      failedCount,
    };
    stateCache.lastRunAt = ranAt;
    stateCache.lastRunSummary = summary;
    persistState();
    return summary;
  })();

  try {
    return await runInFlight;
  } finally {
    runInFlight = null;
  }
}

export async function rewardVerifiedReviewerWithCoupon(input: {
  reviewerEmail: string;
  reviewerName: string;
  productId: number;
  reviewId: number;
  verified: boolean;
}): Promise<IssuedReviewCoupon | null> {
  if (!stateCache.config.enabled) return null;
  const email = sanitizeEmail(input.reviewerEmail);
  if (!email) return null;

  // Check if reviewer already received a review coupon or matches a verified order
  const orders = await fetchVerifiedCustomerOrders().catch(() => []);
  const matchingOrder = orders.find(
    (o) =>
      sanitizeEmail(o.billing?.email) === email &&
      (o.line_items || []).some((li) => li.product_id === input.productId)
  );

  if (!input.verified && !matchingOrder) {
    return null;
  }

  const existing = stateCache.issuedCoupons.find(
    (c) => c.email.toLowerCase() === email && c.orderId === matchingOrder?.id
  );
  if (existing) return existing;

  const prefix = sanitizePlainText(stateCache.config.couponPrefix || 'KIRA-REV', 12)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  const code = `${prefix || 'KIRA-REV'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const expiresAtDate = new Date(
    Date.now() + Math.max(1, stateCache.config.couponExpiryDays) * 24 * 60 * 60 * 1000
  );
  const expiresAt = expiresAtDate.toISOString();

  let syncedToWoo = false;
  if (isWooRestConfigured()) {
    try {
      await wooRestRequest('coupons', {
        method: 'POST',
        body: {
          code,
          discount_type: 'percent',
          amount: String(stateCache.config.couponDiscountPercent),
          individual_use: true,
          usage_limit: 1,
          usage_limit_per_user: 1,
          date_expires: expiresAt.slice(0, 19),
          email_restrictions: [email],
          description: `Verified review reward coupon for ${input.reviewerName} (Review #${input.reviewId})`,
        },
      });
      syncedToWoo = true;
    } catch {
      syncedToWoo = false;
    }
  }

  if (!syncedToWoo) {
    return null;
  }

  const record: IssuedReviewCoupon = {
    code,
    email,
    orderId: matchingOrder?.id,
    reviewId: input.reviewId,
    discountPercent: stateCache.config.couponDiscountPercent,
    expiresAt,
    createdAt: new Date().toISOString(),
    syncedToWoo: true,
  };
  stateCache.issuedCoupons.unshift(record);
  stateCache.issuedCoupons = stateCache.issuedCoupons.slice(0, 500);
  persistState();

  const { apiKey, fromEmail } = getResendConfig();
  if (apiKey) {
    const safeName = escapeHtml(input.reviewerName || 'Valued Customer');
    const safeCode = escapeHtml(code);
    await fetchWithTimeout(
      'https://api.resend.com/emails',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: `Your ${stateCache.config.couponDiscountPercent}% Kira Secret Skincare Thank-You Coupon`,
          html: `<p>Hi ${safeName},</p><p>Thank you for submitting your verified review! Use coupon code <strong>${safeCode}</strong> for <strong>${stateCache.config.couponDiscountPercent}% off</strong> your next order (valid until ${escapeHtml(expiresAt.slice(0, 10))}).</p>`,
        }),
      },
      8000
    ).catch(() => null);
  }

  return record;
}

export async function getReviewOutreachStatus(forcePluginRefresh = false): Promise<{
  config: ReviewOutreachConfig;
  pluginDiagnostics: WordPressReviewPluginDiagnostics;
  metrics: {
    totalVerifiedOrders: number;
    eligiblePendingCount: number;
    skippedAlreadySent: number;
    skippedAlreadyReviewed: number;
    totalSentCount: number;
    totalCouponsIssued: number;
  };
  lastRunAt: string | null;
  lastRunSummary: ReviewOutreachRunSummary | null;
  eligiblePreview: EligibleVerifiedCustomer[];
  recentOutreach: ReviewOutreachSentRecord[];
  issuedCoupons: IssuedReviewCoupon[];
}> {
  const [pluginDiagnostics, scan] = await Promise.all([
    inspectWordPressReviewPlugins(forcePluginRefresh),
    scanEligibleVerifiedCustomers(),
  ]);

  return {
    config: { ...stateCache.config },
    pluginDiagnostics,
    metrics: {
      totalVerifiedOrders: scan.totalVerifiedOrders,
      eligiblePendingCount: scan.eligible.length,
      skippedAlreadySent: scan.skippedAlreadySent,
      skippedAlreadyReviewed: scan.skippedAlreadyReviewed,
      totalSentCount: stateCache.sentOutreach.filter((s) => s.status === 'sent').length,
      totalCouponsIssued: stateCache.issuedCoupons.length,
    },
    lastRunAt: stateCache.lastRunAt,
    lastRunSummary: stateCache.lastRunSummary,
    eligiblePreview: scan.eligible.slice(0, 20),
    recentOutreach: stateCache.sentOutreach.slice(0, 20),
    issuedCoupons: stateCache.issuedCoupons.slice(0, 20),
  };
}

export function updateReviewOutreachConfig(
  patch: Partial<ReviewOutreachConfig>
): ReviewOutreachConfig {
  const current = stateCache.config;
  const next: ReviewOutreachConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    intervalHours:
      typeof patch.intervalHours === 'number' && Number.isFinite(patch.intervalHours)
        ? Math.max(1, Math.min(168, Math.round(patch.intervalHours)))
        : current.intervalHours,
    minDaysAfterOrder:
      typeof patch.minDaysAfterOrder === 'number' && Number.isFinite(patch.minDaysAfterOrder)
        ? Math.max(0, Math.min(90, Math.round(patch.minDaysAfterOrder)))
        : current.minDaysAfterOrder,
    couponDiscountPercent:
      typeof patch.couponDiscountPercent === 'number' && Number.isFinite(patch.couponDiscountPercent)
        ? Math.max(1, Math.min(50, Math.round(patch.couponDiscountPercent)))
        : current.couponDiscountPercent,
    couponExpiryDays:
      typeof patch.couponExpiryDays === 'number' && Number.isFinite(patch.couponExpiryDays)
        ? Math.max(1, Math.min(365, Math.round(patch.couponExpiryDays)))
        : current.couponExpiryDays,
    couponPrefix:
      typeof patch.couponPrefix === 'string' && patch.couponPrefix.trim()
        ? sanitizePlainText(patch.couponPrefix, 12)
            .toUpperCase()
            .replace(/[^A-Z0-9-]/g, '') || current.couponPrefix
        : current.couponPrefix,
    emailSubject:
      typeof patch.emailSubject === 'string' && patch.emailSubject.trim()
        ? sanitizePlainText(patch.emailSubject, 160)
        : current.emailSubject,
  };

  stateCache.config = next;
  persistState();
  return { ...next };
}

export function startReviewOutreachScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  // Periodic background sweep checks whether outreach automation is enabled & interval has elapsed
  const timer = setInterval(() => {
    if (!stateCache.config.enabled) return;
    const intervalMs = Math.max(1, stateCache.config.intervalHours) * 60 * 60 * 1000;
    const lastMs = stateCache.lastRunAt ? new Date(stateCache.lastRunAt).getTime() : 0;
    if (!lastMs || Date.now() - lastMs >= intervalMs) {
      void runReviewOutreachAgent('scheduled').catch(() => null);
    }
  }, 15 * 60 * 1000);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}
