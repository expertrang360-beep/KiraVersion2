import express, { type NextFunction, type Request, type Response } from 'express';
import {
  getServerConfig,
  isDevFixtureMode,
  isNombaConfigured,
  isWooRestConfigured,
} from '../config';
import { fetchWithTimeout, UpstreamApiError } from '../httpClient';
import {
  CART_COOKIE_NAME,
  clearHttpOnlyCookie,
  createRateLimiter,
  extractSessionFromRequest,
  parseCookies,
  requireAuthenticatedCustomer,
  requireCsrfProtection,
  sanitizeEmail,
  sanitizePlainText,
  SESSION_COOKIE_NAME,
  setHttpOnlyCookie,
  type SessionPayload,
} from '../security';
import {
  addCartItem,
  applyCouponToCart,
  buildShippingRatesResponse,
  getCart,
  removeCouponFromCart,
  selectCartShippingRate,
  updateCartCustomer,
  updateCartItemQuantity,
} from '../services/cartService';
import { getCategoryBySlug, listCategories } from '../services/categoryService';
import {
  bulkSetCategoryVisibility,
  getCategoryVisibilityState,
  isCategoryHidden,
  isProductInHiddenCategory,
  setCategoryVisibility,
  updateCategoryPauseNote,
} from '../services/categoryVisibilityService';
import { submitCheckoutOrder } from '../services/checkoutService';
import { validateCouponCode } from '../services/couponService';
import {
  addCustomerPaymentMethod,
  authenticateCustomer,
  deleteCustomerPaymentMethod,
  getCustomerById,
  getCustomerPaymentMethods,
  getCustomerWishlist,
  registerCustomer,
  remoteCustomerCache,
  requestPasswordReset,
  saveCustomerWishlist,
  setDefaultCustomerPaymentMethod,
  updateAccountDetails,
  updateCustomerAddress,
  updateCustomerProfile,
} from '../services/customerService';
import {
  getAuthorizedOrderForCheckout,
  getCustomerOrderDetail,
  initiateOrderPayAction,
  listAdminOrders,
  listCustomerDownloads,
  listCustomerOrders,
  lookupGuestOrder,
  resolveAuthorizedCustomerDownload,
  updateAdminOrderStatus,
} from '../services/orderService';
import {
  extractAllowedNombaCheckoutUrl,
  getAdminPaymentConfiguration,
  getPublicPaymentConfiguration,
  initiateNombaPayment,
  inspectPaymentGateways,
  resetPaymentConfiguration,
  updatePaymentConfiguration,
  verifyAndSettleNombaTransaction,
} from '../services/paymentService';
import {
  getProductById,
  getProductBySlug,
  getProductsByIds,
  getRelatedProducts,
  listProducts,
  updateAdminProduct,
} from '../services/productService';
import { getCurrencyFeed } from '../services/currencyService';
import { listAdminReviews, listReviews, moderateAdminReview, submitProductReview } from '../services/reviewService';
import {
  getReviewOutreachStatus,
  rewardVerifiedReviewerWithCoupon,
  runReviewOutreachAgent,
  updateReviewOutreachConfig,
} from '../services/reviewOutreachService';
import {
  calculateShippingForAddress,
  claimFirstRunAdminPasscode,
  getAdminAuthStatus,
  getShippingConfiguration,
  importWooCommerceShippingConfiguration,
  inspectWooCommerceShippingSetup,
  listShippingZones,
  resetShippingConfiguration,
  unlockWithAdminPasscode,
  updateShippingConfiguration,
  verifyAdminTokenFromRequest,
} from '../services/shippingService';
import { flushAllAdminCaches, getAdminOverviewSnapshot } from '../services/adminService';
import {
  getAdminAnalyticsSnapshot,
  getPublicAnalyticsConfig,
  recordAnalyticsEvent,
  updateAnalyticsConfiguration,
} from '../services/analyticsService';
import { buildOpenSearchSuggestions, suggestCatalogSearch } from '../services/searchService';
import { buildOpenSearchXml, buildRobotsTxt, buildSitemapXml } from '../services/seoService';
import { processNombaWebhook, processWooCommerceWebhook } from '../services/webhookService';
import type { AnalyticsEventType, IntegrationHealthStatus } from '../../src/types/commerce';

type AuthedRequest = Request & { customerSession?: SessionPayload };

const authRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 12,
  message: 'Too many authentication attempts. Please wait a minute before trying again.',
});

const checkoutRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 15,
  message: 'Too many checkout requests. Please wait briefly.',
});

const reviewRateLimit = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 8,
  message: 'Please wait a few minutes before submitting another review.',
});

function getCartTokenFromRequest(req: Request): string | undefined {
  const headerToken = req.headers['x-cart-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[CART_COOKIE_NAME];
}

function sendError(res: Response, err: unknown): void {
  if (err instanceof UpstreamApiError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }
  const status = (err as { statusCode?: number })?.statusCode || 500;
  const message =
    err instanceof Error && status < 500
      ? err.message
      : 'An unexpected storefront error occurred. Please try again.';
  res.status(status).json({ error: message });
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // Enforce CSRF protection on browser-originated mutating API routes
  router.use(requireCsrfProtection);

  // Never publicly cache private or transactional API responses by default
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // --- Public Storefront Mode Check (non-sensitive) ---
  router.get('/health', async (req, res) => {
    const cfg = getServerConfig();
    const isAdmin = verifyAdminTokenFromRequest(req);
    const wooRest = isWooRestConfigured(cfg);
    const nombaReady = isNombaConfigured(cfg);

    let reachable = false;
    let storeName: string | undefined;
    let currency: string | undefined;
    let wooError: string | undefined;

    if (cfg.woo.storeUrl) {
      try {
        const resp = await fetchWithTimeout(`${cfg.woo.storeUrl}/wp-json/wc/store/v1/cart`, {}, 5000);
        if (resp.ok) {
          reachable = true;
          const json = (await resp.json()) as {
            totals?: { currency_code?: string };
          };
          currency = json?.totals?.currency_code;
          storeName = 'Kira Secret Skincare (WooCommerce)';
        } else if (isAdmin) {
          wooError = `Store API responded with HTTP ${resp.status}`;
        }
      } catch (err) {
        if (isAdmin) {
          wooError = err instanceof Error ? err.message : 'Store unreachable';
        }
      }
    }

    const missingNomba: string[] = [];
    if (isAdmin) {
      if (!cfg.nomba.clientId) missingNomba.push('NOMBA_CLIENT_ID');
      if (!cfg.nomba.secretKey) missingNomba.push('NOMBA_SECRET_KEY');
      if (!cfg.nomba.accountId) missingNomba.push('NOMBA_ACCOUNT_ID');
    }

    const status: IntegrationHealthStatus = {
      mode: cfg.woo.storeUrl ? 'live' : 'development-fixture',
      environment: isAdmin ? cfg.nodeEnv : 'production',
      woocommerce: {
        storeUrlConfigured: Boolean(cfg.woo.storeUrl),
        restApiConfigured: isAdmin ? wooRest : false,
        reachable,
        storeName,
        currency,
        ...(isAdmin && wooError ? { error: wooError } : {}),
      },
      nomba: {
        configured: nombaReady,
        supportsStoreApi: false,
        bridgeMode: nombaReady ? 'server-bridge' : 'unconfigured',
        missingVariables: missingNomba,
      },
      wordpressAuth: {
        configured: Boolean(cfg.wordpress.jwtEndpoint || wooRest),
        method: isDevFixtureMode(cfg)
          ? 'development-fixture'
          : cfg.wordpress.jwtEndpoint
            ? 'jwt-or-wp-rest'
            : 'woocommerce-bridge',
      },
      webhooks: {
        secretConfigured: isAdmin ? Boolean(cfg.woo.webhookSecret) : false,
        endpoints: isAdmin ? ['/api/webhooks/woocommerce', '/api/webhooks/nomba'] : [],
      },
    };

    res.json(status);
  });

  // --- Multi-Currency FX Feed ---
  router.get('/currencies', async (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=900, stale-while-revalidate=3600');
      const feed = await getCurrencyFeed();
      res.json(feed);
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Catalog: Categories ---
  router.get('/categories', async (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=300');
      const categories = await listCategories();
      res.json({ categories });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/categories/:slug', async (req, res) => {
    try {
      const category = await getCategoryBySlug(req.params.slug);
      if (!category) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      res.json({ category });
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Catalog: Products ---
  router.get('/products', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=180');
      const result = await listProducts({
        page: req.query.page ? Number(req.query.page) : 1,
        perPage: req.query.perPage ? Number(req.query.perPage) : 12,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        featured: req.query.featured === 'true',
        sort: (req.query.sort as 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'rating' | 'bestselling') || 'featured',
        minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
        maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
        inStockOnly: req.query.inStock === 'true',
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Search Engine: Instant Suggest & OpenSearch ---
  router.get('/search/suggest', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const limit = req.query.limit ? Math.min(12, Math.max(1, Number(req.query.limit))) : 6;
      const suggestions = await suggestCatalogSearch(query, limit);
      res.json(suggestions);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/search/opensearch', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60');
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const payload = await buildOpenSearchSuggestions(query);
      res.type('application/x-suggestions+json').json(payload);
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Storefront Analytics: Public Config & Event Collector ---
  router.get('/analytics/config', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(getPublicAnalyticsConfig());
  });

  router.post('/analytics/event', (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const type = sanitizePlainText(String(body.type || ''), 40) as AnalyticsEventType;
      const result = recordAnalyticsEvent({
        type,
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        path: typeof body.path === 'string' ? body.path : undefined,
        referrer:
          typeof body.referrer === 'string'
            ? body.referrer
            : typeof req.headers.referer === 'string'
              ? req.headers.referer
              : undefined,
        utmSource: typeof body.utmSource === 'string' ? body.utmSource : undefined,
        device:
          body.device === 'mobile' || body.device === 'tablet' || body.device === 'desktop'
            ? body.device
            : undefined,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        productId: body.productId !== undefined ? Number(body.productId) : undefined,
        productName: typeof body.productName === 'string' ? body.productName : undefined,
        productSlug: typeof body.productSlug === 'string' ? body.productSlug : undefined,
        searchQuery: typeof body.searchQuery === 'string' ? body.searchQuery : undefined,
        resultsCount: body.resultsCount !== undefined ? Number(body.resultsCount) : undefined,
        quantity: body.quantity !== undefined ? Number(body.quantity) : undefined,
        valueNgn: body.valueNgn !== undefined ? Number(body.valueNgn) : undefined,
        orderId: body.orderId !== undefined ? Number(body.orderId) : undefined,
        paymentMethod: typeof body.paymentMethod === 'string' ? body.paymentMethod : undefined,
      });
      res.status(202).json(result);
    } catch {
      res.status(202).json({ accepted: false });
    }
  });

  router.get('/products/by-ids', async (req, res) => {
    try {
      const raw = typeof req.query.ids === 'string' ? req.query.ids : '';
      const ids = raw
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      const products = await getProductsByIds(ids);
      res.json({ products });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/products/:slug', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=180');
      const product = await getProductBySlug(req.params.slug);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const [related, reviews] = await Promise.all([
        getRelatedProducts(product).catch(() => []),
        product.rating_count > 0 ? listReviews(product.id).catch(() => []) : Promise.resolve([]),
      ]);
      res.json({ product, related, reviews });
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Reviews ---
  router.get('/reviews', async (req, res) => {
    try {
      const productId = req.query.productId ? Number(req.query.productId) : undefined;
      const verifiedOnly =
        req.query.verified === 'true' || req.query.verified === '1';
      const reviews = await listReviews(productId, { verifiedOnly });
      res.json({ reviews });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/reviews', reviewRateLimit, async (req, res) => {
    try {
      const { productId, reviewer, reviewerEmail, review, rating } = req.body as {
        productId?: number;
        reviewer?: string;
        reviewerEmail?: string;
        review?: string;
        rating?: number;
      };
      const created = await submitProductReview({
        productId: Number(productId),
        reviewer: reviewer || '',
        reviewerEmail: reviewerEmail || '',
        review: review || '',
        rating: Number(rating || 5),
      });
      const issuedCoupon = await rewardVerifiedReviewerWithCoupon({
        reviewerEmail: reviewerEmail || '',
        reviewerName: created.reviewer,
        productId: created.product_id,
        reviewId: created.id,
        verified: created.verified,
      }).catch(() => null);
      res.status(201).json({
        review: created,
        ...(issuedCoupon
          ? {
              coupon: {
                code: issuedCoupon.code,
                discountPercent: issuedCoupon.discountPercent,
                expiresAt: issuedCoupon.expiresAt,
              },
            }
          : {}),
        message: issuedCoupon
          ? `Thank you. Your review has been submitted and your ${issuedCoupon.discountPercent}% reward coupon (${issuedCoupon.code}) is ready.`
          : 'Thank you. Your review has been submitted for moderation.',
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Store API Cart & Coupons & Shipping ---
  router.get('/cart', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const result = await getCart(token);
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/cart/add', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const { productId, variationId, quantity } = req.body as {
        productId?: number;
        variationId?: number;
        quantity?: number;
      };
      const cleanProductId = Number(productId);
      const cleanQuantity = Math.max(1, Math.min(50, Math.round(Number(quantity || 1))));
      if (!Number.isInteger(cleanProductId) || cleanProductId <= 0) {
        res.status(400).json({ error: 'Invalid product identifier.', code: 'VALIDATION_ERROR' });
        return;
      }
      const productToAdd = await getProductById(cleanProductId, { includeHidden: true }).catch(() => null);
      if (productToAdd && isProductInHiddenCategory(productToAdd)) {
        res.status(409).json({
          error: getCategoryVisibilityState().reasonNote,
          code: 'CATEGORY_PAUSED',
        });
        return;
      }
      const result = await addCartItem(token, {
        productId: cleanProductId,
        variationId: variationId ? Number(variationId) : undefined,
        quantity: cleanQuantity,
      });
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/cart/update', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const { key, quantity } = req.body as { key?: string; quantity?: number };
      const result = await updateCartItemQuantity(token, key || '', Number(quantity ?? 1));
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/cart/apply-coupon', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const { code } = req.body as { code?: string };
      const result = await applyCouponToCart(token, code || '');
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/cart/remove-coupon', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const { code } = req.body as { code?: string };
      const result = await removeCouponFromCart(token, code || '');
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/coupons/validate', async (req, res) => {
    try {
      const { code } = req.body as { code?: string };
      const result = await validateCouponCode(code || '');
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/shipping/setup', async (_req, res) => {
    try {
      const setup = await inspectWooCommerceShippingSetup();
      res.json(setup);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/shipping/rates', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const result = await getCart(token);
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(buildShippingRatesResponse(result.cart, result.cartToken));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/shipping/rates', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const hasAddressFields = Boolean(
        body.country || body.state || body.city || body.address_1 || body.postcode || body.shipping || body.billing
      );
      const result = hasAddressFields
        ? await updateCartCustomer(token, body)
        : await getCart(token);
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(buildShippingRatesResponse(result.cart, result.cartToken));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/shipping/update-address', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const shippingObj = (body.shipping as Record<string, unknown> | undefined) || body;
      const country = sanitizePlainText(String(shippingObj.country || ''), 10);
      if (!country) {
        res.status(400).json({
          error: 'Please select a delivery country to calculate shipping rates.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      const result = await updateCartCustomer(token, body);
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(buildShippingRatesResponse(result.cart, result.cartToken));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/shipping/select-method', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const { rateId, packageId } = (req.body || {}) as { rateId?: string; packageId?: number };
      const parsedPkg = packageId !== undefined ? Number(packageId) : undefined;
      const result = await selectCartShippingRate(
        token,
        rateId || '',
        parsedPkg !== undefined && Number.isInteger(parsedPkg) ? parsedPkg : undefined
      );
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(buildShippingRatesResponse(result.cart, result.cartToken));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/shipping/zones', async (_req, res) => {
    try {
      const zones = await listShippingZones();
      res.json({ zones });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/shipping/config', (_req, res) => {
    res.json(getShippingConfiguration());
  });

  router.post('/shipping/calculate', async (req, res) => {
    try {
      if (isDevFixtureMode()) {
        const { country, state, subtotalNgn } = req.body as {
          country?: string;
          state?: string;
          subtotalNgn?: number;
        };
        const result = calculateShippingForAddress({
          country: sanitizePlainText(country || 'NG', 10),
          state: sanitizePlainText(state || '', 80),
          subtotalNgn: Number(subtotalNgn || 0),
        });
        res.json(result);
        return;
      }
      const token = getCartTokenFromRequest(req);
      const updated = await updateCartCustomer(token, req.body || {});
      if (updated.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, updated.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(buildShippingRatesResponse(updated.cart, updated.cartToken));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/shipping/admin/status', (req, res) => {
    res.json(getAdminAuthStatus(req));
  });

  router.post('/shipping/admin/claim', authRateLimit, (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const adminToken = claimFirstRunAdminPasscode(passcode || '');
      res.status(201).json({ adminToken, status: getAdminAuthStatus() });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/shipping/admin/unlock', authRateLimit, (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const adminToken = unlockWithAdminPasscode(passcode || '');
      res.json({ adminToken, status: getAdminAuthStatus() });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/shipping/config', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required to update shipping configuration.' });
        return;
      }
      const updated = updateShippingConfiguration(req.body || {});
      res.json(updated);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/shipping/config/reset', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required to reset shipping configuration.' });
        return;
      }
      res.json(resetShippingConfiguration());
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/shipping/import-woocommerce', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res
          .status(401)
          .json({ error: 'Admin verification required to import WooCommerce shipping settings.' });
        return;
      }
      const imported = await importWooCommerceShippingConfiguration();
      res.json(imported);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/cart/select-shipping', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const { rateId } = req.body as { rateId?: string };
      const result = await selectCartShippingRate(token, rateId || '');
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/cart/update-customer', async (req, res) => {
    try {
      const token = getCartTokenFromRequest(req);
      const result = await updateCartCustomer(token, req.body || {});
      if (result.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, result.cartToken, 60 * 60 * 24 * 14);
      }
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Payment Gateways & Configuration ---
  router.get('/payment/gateways', async (_req, res) => {
    try {
      const gateways = await inspectPaymentGateways();
      res.json({ gateways });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/payment/config', (_req, res) => {
    res.json(getPublicPaymentConfiguration());
  });

  router.get('/payment/admin/config', (req, res) => {
    if (!verifyAdminTokenFromRequest(req)) {
      res.status(401).json({ error: 'Admin verification required to inspect payment settings.' });
      return;
    }
    res.json(getAdminPaymentConfiguration());
  });

  router.put('/payment/config', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required to update payment configuration.' });
        return;
      }
      const updated = updatePaymentConfiguration(req.body || {});
      res.json(updated);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/payment/config/reset', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required to reset payment configuration.' });
        return;
      }
      res.json(resetPaymentConfiguration());
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Unified Store Admin Panel API ---
  router.get('/admin/status', (req, res) => {
    res.json(getAdminAuthStatus(req));
  });

  router.post('/admin/claim', authRateLimit, (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const adminToken = claimFirstRunAdminPasscode(passcode || '');
      res.status(201).json({ adminToken, status: getAdminAuthStatus() });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/admin/unlock', authRateLimit, (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const adminToken = unlockWithAdminPasscode(passcode || '');
      res.json({ adminToken, status: getAdminAuthStatus() });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/overview', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const overview = await getAdminOverviewSnapshot();
      res.json(overview);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/diagnostics', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const cfg = getServerConfig();
      const wooRest = isWooRestConfigured(cfg);
      const nombaReady = isNombaConfigured(cfg);

      let reachable = false;
      let storeName: string | undefined;
      let currency: string | undefined;
      let wooError: string | undefined;

      if (cfg.woo.storeUrl) {
        try {
          const resp = await fetchWithTimeout(`${cfg.woo.storeUrl}/wp-json/wc/store/v1/cart`, {}, 35000);
          if (resp.ok) {
            reachable = true;
            const json = (await resp.json()) as {
              totals?: { currency_code?: string };
            };
            currency = json?.totals?.currency_code;
            storeName = 'Kira Secret Skincare (WooCommerce)';
          } else {
            wooError = `Store API responded with HTTP ${resp.status}`;
          }
        } catch (err) {
          wooError = err instanceof Error ? err.message : 'Store unreachable';
        }
      }

      const missingNomba: string[] = [];
      if (!cfg.nomba.clientId) missingNomba.push('NOMBA_CLIENT_ID');
      if (!cfg.nomba.secretKey) missingNomba.push('NOMBA_SECRET_KEY');
      if (!cfg.nomba.accountId) missingNomba.push('NOMBA_ACCOUNT_ID');

      const diagnostics: IntegrationHealthStatus = {
        mode: cfg.woo.storeUrl ? 'live' : 'development-fixture',
        environment: cfg.nodeEnv,
        woocommerce: {
          storeUrlConfigured: Boolean(cfg.woo.storeUrl),
          restApiConfigured: wooRest,
          reachable,
          storeName,
          currency,
          error: wooError,
        },
        nomba: {
          configured: nombaReady,
          supportsStoreApi: false,
          bridgeMode: nombaReady ? 'server-bridge' : 'unconfigured',
          missingVariables: missingNomba,
        },
        wordpressAuth: {
          configured: Boolean(cfg.wordpress.jwtEndpoint || wooRest),
          method: isDevFixtureMode(cfg)
            ? 'development-fixture'
            : cfg.wordpress.jwtEndpoint
              ? 'jwt-or-wp-rest'
              : 'woocommerce-bridge',
        },
        webhooks: {
          secretConfigured: Boolean(cfg.woo.webhookSecret),
          endpoints: ['/api/webhooks/woocommerce', '/api/webhooks/nomba'],
        },
      };

      res.json(diagnostics);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/orders', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const result = await listAdminOrders({
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/orders/:id', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const orderId = Number(req.params.id);
      const { status, transactionId } = (req.body || {}) as {
        status?: string;
        transactionId?: string;
      };
      const updated = await updateAdminOrderStatus(orderId, { status, transactionId });
      res.json({ order: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  const buildAdminCategoriesResponse = async () => {
    const all = await listCategories({ includeHidden: true });
    const state = getCategoryVisibilityState();
    const managed = all.map((c) => ({
      ...c,
      visible: !isCategoryHidden(c),
    }));
    const visibleCount = managed.filter((c) => c.visible).length;
    return {
      categories: managed,
      totalCount: managed.length,
      visibleCount,
      hiddenCount: managed.length - visibleCount,
      reasonNote: state.reasonNote,
      updatedAt: state.updatedAt,
    };
  };

  router.get('/admin/categories', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      res.json(await buildAdminCategoriesResponse());
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/categories/visibility', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const { slug, id, visible } = (req.body || {}) as {
        slug?: unknown;
        id?: unknown;
        visible?: unknown;
      };
      if (typeof slug !== 'string' || !slug.trim() || typeof visible !== 'boolean') {
        res.status(400).json({ error: 'Valid category slug and visible boolean are required.' });
        return;
      }
      setCategoryVisibility({
        slug,
        id: id !== undefined ? Number(id) : undefined,
        visible,
      });
      res.json(await buildAdminCategoriesResponse());
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/categories/bulk-visibility', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const { categories, visible } = (req.body || {}) as {
        categories?: unknown;
        visible?: unknown;
      };
      if (!Array.isArray(categories) || typeof visible !== 'boolean') {
        res.status(400).json({ error: 'Categories array and visible boolean are required.' });
        return;
      }
      const validItems = categories
        .filter((item): item is { slug: string; id?: number } =>
          Boolean(item && typeof item === 'object' && typeof (item as { slug?: unknown }).slug === 'string')
        )
        .map((item) => ({
          slug: item.slug,
          id: item.id !== undefined ? Number(item.id) : undefined,
        }));
      bulkSetCategoryVisibility(validItems, visible);
      res.json(await buildAdminCategoriesResponse());
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/categories/note', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const { reasonNote } = (req.body || {}) as { reasonNote?: unknown };
      if (typeof reasonNote !== 'string') {
        res.status(400).json({ error: 'Notice message must be text.' });
        return;
      }
      const updated = updateCategoryPauseNote(reasonNote);
      res.json({ reasonNote: updated.reasonNote, updatedAt: updated.updatedAt });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/products', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const result = await listProducts({
        page: req.query.page ? Number(req.query.page) : 1,
        perPage: req.query.perPage ? Number(req.query.perPage) : 48,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        includeHiddenCategories: true,
      });
      res.json({ ...result, wooRestConfigured: isWooRestConfigured() });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/products/:id', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const productId = Number(req.params.id);
      const result = await updateAdminProduct(productId, req.body || {});
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/reviews', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const statusParam =
        typeof req.query.status === 'string'
          ? (req.query.status as 'approved' | 'hold' | 'spam' | 'trash' | 'all')
          : 'all';
      const reviews = await listAdminReviews(statusParam);
      res.json({ reviews, wooRestConfigured: isWooRestConfigured() });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/reviews/:id', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const reviewId = Number(req.params.id);
      const { status } = (req.body || {}) as { status?: 'approved' | 'hold' | 'spam' | 'trash' };
      const updated = await moderateAdminReview(reviewId, status || 'approved');
      res.json({ review: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/reviews/outreach', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
      const status = await getReviewOutreachStatus(forceRefresh);
      res.json(status);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/admin/reviews/outreach/run', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const summary = await runReviewOutreachAgent('manual');
      const status = await getReviewOutreachStatus(false);
      res.json({ summary, status });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/admin/reviews/outreach/config', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const config = updateReviewOutreachConfig(req.body || {});
      res.json({ config });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/admin/cache/flush', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      res.json(flushAllAdminCaches());
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/analytics', async (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const days = req.query.days ? Number(req.query.days) : 7;
      const snapshot = await getAdminAnalyticsSnapshot(days);
      res.json(snapshot);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/admin/analytics/config', (req, res) => {
    try {
      if (!verifyAdminTokenFromRequest(req)) {
        res.status(401).json({ error: 'Admin verification required.' });
        return;
      }
      const body = (req.body || {}) as {
        trackingEnabled?: boolean;
        gaMeasurementId?: string;
        googleSiteVerification?: string;
      };
      const updated = updateAnalyticsConfiguration(body);
      res.json(updated);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/checkout', checkoutRateLimit, async (req, res) => {
    try {
      const session = extractSessionFromRequest(req);
      const token = getCartTokenFromRequest(req);
      const {
        billing,
        shipping,
        shipToDifferentAddress,
        customerNote,
        paymentMethod,
        selectedShippingRateId,
        currency,
      } = req.body;

      // Reject checkout if any item in the customer's bag belongs to a switched-off category
      const currentCart = await getCart(token).catch(() => null);
      if (currentCart?.cart?.items?.length) {
        const checked = await Promise.all(
          currentCart.cart.items.map(async (item) => {
            const prod = await getProductById(item.id, { includeHidden: true }).catch(() => null);
            return prod && isProductInHiddenCategory(prod) ? item.name : null;
          })
        );
        const blockedNames = Array.from(new Set(checked.filter((n): n is string => Boolean(n))));
        if (blockedNames.length > 0) {
          res.status(409).json({
            error: `Some items in your bag are unavailable right now: ${blockedNames.join(', ')}. ${getCategoryVisibilityState().reasonNote}`,
            code: 'CATEGORY_PAUSED',
          });
          return;
        }
      }

      const checkoutResult = await submitCheckoutOrder({
        cartToken: token,
        customerId: session?.customerId,
        billing,
        shipping,
        shipToDifferentAddress,
        customerNote,
        paymentMethod,
        selectedShippingRateId,
        currency: typeof currency === 'string' ? currency : undefined,
      });

      if (checkoutResult.cartToken) {
        setHttpOnlyCookie(res, req, CART_COOKIE_NAME, checkoutResult.cartToken, 60 * 60 * 24 * 14);
      }

      const rawRedirect = (checkoutResult.storeApiPaymentResult as { redirect_url?: unknown } | undefined)
        ?.redirect_url;
      const nombaCheckoutLink = extractAllowedNombaCheckoutUrl(rawRedirect) || undefined;

      recordAnalyticsEvent({
        type: 'purchase',
        path: `/checkout/order-received/${checkoutResult.order.id}`,
        orderId: checkoutResult.order.id,
        valueNgn: Number(checkoutResult.baseTotalNgn || checkoutResult.order.total || 0),
        paymentMethod: checkoutResult.order.payment_method_title || paymentMethod,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      });

      res.status(201).json({
        ...checkoutResult,
        ...(nombaCheckoutLink ? { nombaCheckoutLink } : {}),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/checkout/order-received/:orderId', async (req, res) => {
    try {
      const session = extractSessionFromRequest(req);
      const orderId = Number(req.params.orderId);
      const orderKey = typeof req.query.key === 'string' ? req.query.key : undefined;
      const [order, gateways] = await Promise.all([
        getAuthorizedOrderForCheckout(orderId, {
          customerId: session?.customerId,
          orderKey,
        }),
        inspectPaymentGateways().catch(() => []),
      ]);
      res.json({ order, gateways });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/checkout/order-pay/:orderId', async (req, res) => {
    try {
      const session = extractSessionFromRequest(req);
      const orderId = Number(req.params.orderId);
      const orderKey = typeof req.query.key === 'string' ? req.query.key : undefined;
      const [order, gateways] = await Promise.all([
        getAuthorizedOrderForCheckout(orderId, {
          customerId: session?.customerId,
          orderKey,
        }),
        inspectPaymentGateways().catch(() => []),
      ]);
      const normalizedStatus = (order.status || '').toLowerCase();
      const eligibleForPayment = Boolean(order.needs_payment) || normalizedStatus === 'on-hold';
      const awaitingManualTransfer =
        normalizedStatus === 'on-hold' ||
        ['bacs', 'bank_transfer', 'western_union'].includes(
          (order.payment_method || '').toLowerCase()
        );
      res.json({
        order,
        gateways,
        eligibleForPayment,
        awaitingManualTransfer,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/checkout/order-pay/:orderId', checkoutRateLimit, async (req, res) => {
    try {
      const session = extractSessionFromRequest(req);
      const orderId = Number(req.params.orderId);
      const { orderKey, paymentMethod } = (req.body || {}) as {
        orderKey?: string;
        paymentMethod?: string;
      };
      const result = await initiateOrderPayAction(orderId, {
        customerId: session?.customerId,
        orderKey: orderKey || (typeof req.query.key === 'string' ? req.query.key : undefined),
        paymentMethod: paymentMethod || 'bacs',
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/payment/nomba/initiate', checkoutRateLimit, async (req, res) => {
    try {
      const cfg = getServerConfig();
      const session = extractSessionFromRequest(req);
      const { orderId, email, orderKey } = req.body as {
        orderId?: number;
        email?: string;
        orderKey?: string;
      };
      const cleanOrderId = Number(orderId);
      const order = await getAuthorizedOrderForCheckout(cleanOrderId, {
        customerId: session?.customerId,
        orderKey,
      });
      const keyParam = orderKey ? `&key=${encodeURIComponent(orderKey)}` : '';
      const callbackUrl = `${cfg.siteUrl}/checkout/verify?orderId=${cleanOrderId}${keyParam}`;
      const payment = await initiateNombaPayment({
        orderId: cleanOrderId,
        customerEmail: sanitizeEmail(email || order.billing?.email) || 'customer@kirasecretskincare1.com',
        callbackUrl,
      });
      res.json(payment);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/payment/nomba/verify', checkoutRateLimit, async (req, res) => {
    try {
      const session = extractSessionFromRequest(req);
      const { orderId, orderReference, orderKey } = req.body as {
        orderId?: number;
        orderReference?: string;
        orderKey?: string;
      };
      const cleanOrderId = Number(orderId);
      if (session?.customerId || orderKey) {
        await getAuthorizedOrderForCheckout(cleanOrderId, {
          customerId: session?.customerId,
          orderKey: orderKey || (typeof req.query.key === 'string' ? req.query.key : undefined),
        });
      }
      const verification = await verifyAndSettleNombaTransaction({
        orderId: cleanOrderId,
        orderReference: orderReference || '',
      });
      res.json(verification);
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Customer Authentication & Account ---
  router.get('/auth/session', async (req, res) => {
    try {
      const session = extractSessionFromRequest(req);
      if (!session) {
        res.json({ authenticated: false, customer: null });
        return;
      }
      let customer = await getCustomerById(session.customerId);
      if (!customer && session.email) {
        const firstName = session.firstName || 'Customer';
        const lastName = session.lastName || '';
        customer = {
          id: session.customerId,
          email: session.email,
          first_name: firstName,
          last_name: lastName,
          display_name: [firstName, lastName].filter(Boolean).join(' ') || session.email.split('@')[0],
          username: session.email.split('@')[0],
          billing: {
            first_name: firstName,
            last_name: lastName,
            company: '',
            address_1: '',
            address_2: '',
            city: '',
            state: '',
            postcode: '',
            country: 'NG',
            email: session.email,
            phone: '',
          },
          shipping: {
            first_name: firstName,
            last_name: lastName,
            company: '',
            address_1: '',
            address_2: '',
            city: '',
            state: '',
            postcode: '',
            country: 'NG',
          },
        };
        remoteCustomerCache.set(session.customerId, customer);
      }
      if (!customer) {
        res.json({ authenticated: false, customer: null });
        return;
      }
      res.json({ authenticated: true, customer });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/auth/login', authRateLimit, async (req, res) => {
    try {
      const { email, emailOrUsername, username, password } = req.body as {
        email?: string;
        emailOrUsername?: string;
        username?: string;
        password?: string;
      };
      const { customer, sessionToken } = await authenticateCustomer({
        emailOrUsername: emailOrUsername || email || username || '',
        password: password || '',
      });
      setHttpOnlyCookie(res, req, SESSION_COOKIE_NAME, sessionToken);
      res.json({ customer, sessionToken });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/auth/register', authRateLimit, async (req, res) => {
    try {
      const { email, password, firstName, lastName } = req.body as {
        email?: string;
        password?: string;
        firstName?: string;
        lastName?: string;
      };
      const { customer, sessionToken } = await registerCustomer({
        email: email || '',
        password: password || '',
        firstName: firstName || '',
        lastName: lastName || '',
      });
      setHttpOnlyCookie(res, req, SESSION_COOKIE_NAME, sessionToken);
      res.status(201).json({ customer, sessionToken });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/auth/logout', (req, res) => {
    clearHttpOnlyCookie(res, req, SESSION_COOKIE_NAME);
    res.json({ loggedOut: true });
  });

  router.post('/auth/password-reset', authRateLimit, async (req, res) => {
    try {
      const { email, identifier } = req.body as { email?: string; identifier?: string };
      const result = await requestPasswordReset(identifier || email || '');
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/auth/lost-password', authRateLimit, async (req, res) => {
    try {
      const { email, identifier } = req.body as { email?: string; identifier?: string };
      const result = await requestPasswordReset(identifier || email || '');
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/account/profile', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const updated = await updateCustomerProfile(session.customerId, req.body);
      res.json({ customer: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/account/edit-account', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const body = (req.body || {}) as {
        first_name?: string;
        last_name?: string;
        display_name?: string;
        email?: string;
        current_password?: string;
        new_password?: string;
      };
      const { customer, sessionToken } = await updateAccountDetails(session.customerId, {
        first_name: body.first_name || '',
        last_name: body.last_name || '',
        display_name: body.display_name,
        email: body.email || '',
        current_password: body.current_password,
        new_password: body.new_password,
      });
      setHttpOnlyCookie(res, req, SESSION_COOKIE_NAME, sessionToken);
      res.json({ customer, sessionToken });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/account/edit-address', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const { type, address } = (req.body || {}) as {
        type?: 'billing' | 'shipping';
        address?: Record<string, unknown>;
      };
      const updated = await updateCustomerAddress(
        session.customerId,
        type === 'shipping' ? 'shipping' : 'billing',
        (address || {}) as Record<string, string>
      );
      res.json({ customer: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/account/orders', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const result = await listCustomerOrders(session.customerId, {
        page: req.query.page ? Number(req.query.page) : 1,
        perPage: req.query.perPage ? Number(req.query.perPage) : 10,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/account/orders/:id', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const orderId = Number(req.params.id);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order identifier.', code: 'VALIDATION_ERROR' });
        return;
      }
      const order = await getCustomerOrderDetail(orderId, session.customerId);
      res.json({ order });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/account/downloads', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const downloads = await listCustomerDownloads(session.customerId);
      res.json({ downloads });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/account/downloads/:downloadId', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const orderId = req.query.orderId ? Number(req.query.orderId) : undefined;
      const result = await resolveAuthorizedCustomerDownload(
        session.customerId,
        req.params.downloadId,
        orderId
      );
      const buf = await result.upstreamResponse.buffer();
      const contentType =
        result.upstreamResponse.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buf);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/account/payment-methods', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const result = await getCustomerPaymentMethods(session.customerId);
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/account/payment-methods/add', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const created = await addCustomerPaymentMethod(session.customerId, req.body || {});
      res.status(201).json({ method: created });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/account/payment-methods/delete', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const { tokenId } = (req.body || {}) as { tokenId?: number };
      const result = await deleteCustomerPaymentMethod(session.customerId, Number(tokenId));
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/account/payment-methods/default', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const { tokenId } = (req.body || {}) as { tokenId?: number };
      const result = await setDefaultCustomerPaymentMethod(session.customerId, Number(tokenId));
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/account/wishlist', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const productIds = await getCustomerWishlist(session.customerId);
      res.json({ productIds });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.put('/account/wishlist', requireAuthenticatedCustomer, async (req: AuthedRequest, res) => {
    try {
      const session = req.customerSession!;
      const { productIds } = req.body as { productIds?: number[] };
      const saved = await saveCustomerWishlist(session.customerId, Array.isArray(productIds) ? productIds : []);
      res.json({ productIds: saved });
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Guest / Quick Order Status Lookup (requires both Order Number + exact Billing Email) ---
  router.post('/orders/lookup', authRateLimit, async (req, res) => {
    try {
      const { orderNumber, email } = req.body as { orderNumber?: string; email?: string };
      const order = await lookupGuestOrder({
        orderNumber: sanitizePlainText(orderNumber, 40),
        email: sanitizeEmail(email),
      });
      res.json({ order });
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Contact & Newsletter ---
  router.post('/contact', reviewRateLimit, (req, res) => {
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizeEmail(req.body?.email);
    const message = sanitizePlainText(req.body?.message, 2000);

    if (!name || !email || !message) {
      res.status(400).json({ error: 'Please provide your name, email address, and message.' });
      return;
    }

    res.json({
      accepted: true,
      message: 'Thank you for reaching out. Our skincare concierge will respond within 1 business day.',
    });
  });

  router.post('/newsletter', reviewRateLimit, (req, res) => {
    const email = sanitizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    res.json({
      subscribed: true,
      message: 'Thank you for subscribing to Kira Secret Skincare updates.',
    });
  });

  // --- Signed Webhooks (raw body passed from server.ts) ---
  router.post('/webhooks/woocommerce', (req, res) => {
    try {
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const result = processWooCommerceWebhook({
        rawBody,
        signature: req.headers['x-wc-webhook-signature'] as string | undefined,
        topic: req.headers['x-wc-webhook-topic'] as string | undefined,
        deliveryId: req.headers['x-wc-webhook-delivery-id'] as string | undefined,
        payload: (req.body || {}) as Record<string, unknown>,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/webhooks/nomba', async (req, res) => {
    try {
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const result = await processNombaWebhook({
        rawBody,
        signature: (req.headers['x-nomba-signature'] || req.headers['nomba-signature']) as
          | string
          | undefined,
        payload: (req.body || {}) as Record<string, unknown>,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/seo/robots', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(buildRobotsTxt());
  });

  router.get('/seo/opensearch', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.type('application/opensearchdescription+xml').send(buildOpenSearchXml());
  });

  router.get('/seo/sitemap', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    const { xml } = await buildSitemapXml();
    res.type('application/xml').send(xml);
  });

  router.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number; statusCode?: number })?.status ||
      (err as { statusCode?: number })?.statusCode ||
      500;
    if (status === 400 || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request payload.', code: 'BAD_REQUEST' });
      return;
    }
    res.status(status).json({ error: 'An unexpected storefront error occurred.', code: 'SERVER_ERROR' });
  });

  return router;
}
