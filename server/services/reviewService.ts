import { catalogCache } from '../cache';
import { assertWooConfiguredInProd, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { DEV_REVIEWS } from '../devFixtures';
import {
  isWooRestAuthOrPermissionError,
  UpstreamApiError,
  wooRestRequest,
  wooStoreApiRequest,
} from '../httpClient';
import { sanitizeEmail, sanitizePlainText, stripHtmlToText } from '../security';
import type { ProductReview } from '../../src/types/commerce';

interface WooRawReview {
  id: number;
  product_id: number;
  product_name?: string;
  product_permalink?: string;
  product_image?: {
    src?: string;
    thumbnail?: string;
  };
  reviewer: string;
  review: string;
  rating: number;
  date_created: string;
  verified: boolean;
  status?: 'approved' | 'hold' | 'spam' | 'trash';
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&#038;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#8217;/g, '’')
    .replace(/&#8211;/g, '–')
    .replace(/&ndash;/g, '–');
}

function extractProductSlugFromPermalink(permalink?: string): string | undefined {
  if (!permalink) return undefined;
  try {
    const parsed = new URL(permalink);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    return last ? sanitizePlainText(last, 160) : undefined;
  } catch {
    return undefined;
  }
}

function sanitizeSafeImageUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function mapReview(raw: WooRawReview): ProductReview {
  return {
    id: raw.id,
    product_id: raw.product_id,
    product_name: raw.product_name ? decodeHtmlEntities(sanitizePlainText(raw.product_name, 180)) : undefined,
    product_slug: extractProductSlugFromPermalink(raw.product_permalink),
    product_image: sanitizeSafeImageUrl(raw.product_image?.src || raw.product_image?.thumbnail),
    reviewer: decodeHtmlEntities(sanitizePlainText(raw.reviewer, 100)),
    review: decodeHtmlEntities(stripHtmlToText(raw.review)),
    rating: Math.min(5, Math.max(1, Number(raw.rating || 5))),
    date_created: raw.date_created,
    verified: Boolean(raw.verified),
    status: raw.status || 'approved',
  };
}

type ReviewStatus = 'approved' | 'hold' | 'spam' | 'trash';

const adminReviewStatusOverrides = new Map<number, ReviewStatus>();

async function fetchAllRestReviews(productId?: number, status = 'approved'): Promise<ProductReview[]> {
  const all: ProductReview[] = [];
  const seen = new Set<number>();
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= 15) {
    const { data, headers } = await wooRestRequest<WooRawReview[]>('products/reviews', {
      query: {
        product: productId,
        status,
        per_page: 100,
        page,
      },
    });
    const headerPages = Number(headers.get('x-wp-totalpages') || 1);
    if (Number.isFinite(headerPages) && headerPages > 0) {
      totalPages = headerPages;
    }
    for (const raw of data) {
      if (!seen.has(raw.id)) {
        seen.add(raw.id);
        all.push(mapReview(raw));
      }
    }
    if (data.length < 100) break;
    page += 1;
  }

  return all;
}

async function fetchAllStoreApiReviews(productId?: number): Promise<ProductReview[]> {
  const all: ProductReview[] = [];
  const seen = new Set<number>();
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= 15) {
    const { data, headers } = await wooStoreApiRequest<WooRawReview[]>('products/reviews', {
      query: {
        product_id: productId,
        per_page: 100,
        page,
      },
    });
    const headerPages = Number(headers.get('x-wp-totalpages') || 1);
    if (Number.isFinite(headerPages) && headerPages > 0) {
      totalPages = headerPages;
    }
    for (const raw of data) {
      if (!seen.has(raw.id)) {
        seen.add(raw.id);
        all.push(mapReview(raw));
      }
    }
    if (data.length < 100) break;
    page += 1;
  }

  return all;
}

export async function listReviews(
  productId?: number,
  options: { verifiedOnly?: boolean } = {}
): Promise<ProductReview[]> {
  assertWooConfiguredInProd();
  const applyFilters = (items: ProductReview[]) =>
    items
      .map((r) => ({ ...r, status: adminReviewStatusOverrides.get(r.id) || r.status }))
      .filter((r) => r.status === 'approved' && (!options.verifiedOnly || r.verified));

  if (!isWooStoreConfigured()) {
    const list = productId
      ? DEV_REVIEWS.filter((r) => r.product_id === productId)
      : DEV_REVIEWS;
    return applyFilters(list);
  }

  const cacheKey = `reviews:${productId || 'all'}`;
  const cached = catalogCache.get<ProductReview[]>(cacheKey);
  if (cached) {
    return applyFilters(cached);
  }

  let reviews: ProductReview[] = [];
  let restSucceeded = false;
  if (isWooRestConfigured()) {
    try {
      reviews = await fetchAllRestReviews(productId, 'approved');
      restSucceeded = true;
    } catch {
      // fall through to Store API public reviews
    }
  }

  if (!restSucceeded) {
    try {
      reviews = await fetchAllStoreApiReviews(productId);
    } catch {
      reviews = [];
    }
  }

  catalogCache.set(cacheKey, reviews, 1000 * 60 * 10);
  return applyFilters(reviews);
}

export async function listAdminReviews(statusFilter?: ReviewStatus | 'all'): Promise<ProductReview[]> {
  assertWooConfiguredInProd();
  let rawList: ProductReview[] = [];

  if (!isWooStoreConfigured()) {
    rawList = DEV_REVIEWS.map((r) => ({
      ...r,
      status: adminReviewStatusOverrides.get(r.id) || r.status,
    }));
  } else {
    let restLoaded = false;
    if (isWooRestConfigured()) {
      try {
        rawList = await fetchAllRestReviews(
          undefined,
          statusFilter && statusFilter !== 'all' ? statusFilter : 'any'
        );
        restLoaded = true;
      } catch (err) {
        if (!isWooRestAuthOrPermissionError(err)) {
          rawList = [];
          restLoaded = true;
        }
      }
    }

    if (!restLoaded) {
      try {
        const storeReviews = await fetchAllStoreApiReviews();
        rawList = storeReviews.map((mapped) => ({
          ...mapped,
          status: adminReviewStatusOverrides.get(mapped.id) || mapped.status,
        }));
      } catch {
        rawList = [];
      }
    }
  }

  if (statusFilter && statusFilter !== 'all') {
    return rawList.filter((r) => r.status === statusFilter);
  }
  return rawList;
}

export async function moderateAdminReview(
  reviewId: number,
  nextStatus: ReviewStatus
): Promise<ProductReview> {
  assertWooConfiguredInProd();
  const cleanId = Number(reviewId);
  if (!Number.isInteger(cleanId) || cleanId <= 0) {
    throw new UpstreamApiError('Invalid review identifier.', 400, 'VALIDATION_ERROR');
  }
  if (!['approved', 'hold', 'spam', 'trash'].includes(nextStatus)) {
    throw new UpstreamApiError('Unsupported review moderation status.', 400, 'VALIDATION_ERROR');
  }

  adminReviewStatusOverrides.set(cleanId, nextStatus);
  catalogCache.invalidatePrefix('reviews:');

  if (!isWooStoreConfigured()) {
    const found = DEV_REVIEWS.find((r) => r.id === cleanId);
    if (!found) {
      throw new UpstreamApiError('Review not found.', 404, 'REVIEW_NOT_FOUND');
    }
    found.status = nextStatus;
    return { ...found };
  }

  if (isWooRestConfigured()) {
    const { data } = await wooRestRequest<WooRawReview>(`products/reviews/${cleanId}`, {
      method: 'PUT',
      body: { status: nextStatus },
    });
    return mapReview(data);
  }

  const existing = (await listAdminReviews('all')).find((r) => r.id === cleanId);
  if (!existing) {
    throw new UpstreamApiError('Review not found.', 404, 'REVIEW_NOT_FOUND');
  }
  return { ...existing, status: nextStatus };
}

export async function submitProductReview(input: {
  productId: number;
  reviewer: string;
  reviewerEmail: string;
  review: string;
  rating: number;
}): Promise<ProductReview> {
  assertWooConfiguredInProd();

  const productId = Number(input.productId);
  const reviewer = sanitizePlainText(input.reviewer, 80);
  const reviewerEmail = sanitizeEmail(input.reviewerEmail);
  const review = sanitizePlainText(input.review, 1500);
  const rawRating = Number(input.rating);
  const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(1, Math.round(rawRating))) : 5;

  if (!Number.isInteger(productId) || productId <= 0 || !reviewer || !reviewerEmail || !review) {
    throw new UpstreamApiError(
      'Please complete your name, valid email, rating, and review message.',
      400,
      'REVIEW_VALIDATION_ERROR'
    );
  }

  if (!isWooStoreConfigured()) {
    const devCreated: ProductReview = {
      id: Date.now(),
      product_id: productId,
      reviewer,
      review,
      rating,
      date_created: new Date().toISOString(),
      verified: false,
      status: 'approved',
    };
    DEV_REVIEWS.unshift(devCreated);
    return devCreated;
  }

  if (!isWooRestConfigured()) {
    throw new UpstreamApiError(
      'Submitting new reviews requires WOOCOMMERCE_CONSUMER_KEY and WOOCOMMERCE_CONSUMER_SECRET to be configured in Settings → Secrets.',
      503,
      'WOO_REST_REQUIRED'
    );
  }

  const { data } = await wooRestRequest<WooRawReview>('products/reviews', {
    method: 'POST',
    body: {
      product_id: productId,
      reviewer,
      reviewer_email: reviewerEmail,
      review,
      rating,
    },
  });

  catalogCache.invalidatePrefix('reviews:');
  return mapReview(data);
}
