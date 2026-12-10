import { catalogCache } from '../cache';
import { assertWooConfiguredInProd, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { DEV_REVIEWS } from '../devFixtures';
import { UpstreamApiError, wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizeEmail, sanitizePlainText, stripHtmlToText } from '../security';
import type { ProductReview } from '../../src/types/commerce';

interface WooRawReview {
  id: number;
  product_id: number;
  product_name?: string;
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

function mapReview(raw: WooRawReview): ProductReview {
  return {
    id: raw.id,
    product_id: raw.product_id,
    product_name: raw.product_name ? decodeHtmlEntities(sanitizePlainText(raw.product_name, 180)) : undefined,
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

export async function listReviews(productId?: number): Promise<ProductReview[]> {
  assertWooConfiguredInProd();
  if (!isWooStoreConfigured()) {
    const list = productId
      ? DEV_REVIEWS.filter((r) => r.product_id === productId)
      : DEV_REVIEWS;
    return list
      .map((r) => ({ ...r, status: adminReviewStatusOverrides.get(r.id) || r.status }))
      .filter((r) => r.status === 'approved');
  }

  const cacheKey = `reviews:${productId || 'all'}`;
  const cached = catalogCache.get<ProductReview[]>(cacheKey);
  if (cached) {
    return cached
      .map((r) => ({ ...r, status: adminReviewStatusOverrides.get(r.id) || r.status }))
      .filter((r) => r.status === 'approved');
  }

  let reviews: ProductReview[] = [];
  let restSucceeded = false;
  if (isWooRestConfigured()) {
    try {
      const { data } = await wooRestRequest<WooRawReview[]>('products/reviews', {
        query: {
          product: productId,
          status: 'approved',
          per_page: 20,
        },
      });
      reviews = data.map(mapReview);
      restSucceeded = true;
    } catch {
      // fall through to Store API public reviews
    }
  }

  if (!restSucceeded) {
    try {
      const { data } = await wooStoreApiRequest<WooRawReview[]>('products/reviews', {
        query: {
          product_id: productId,
          per_page: 20,
        },
      });
      reviews = data.map(mapReview);
    } catch {
      reviews = [];
    }
  }

  catalogCache.set(cacheKey, reviews, 1000 * 60 * 10);
  return reviews
    .map((r) => ({ ...r, status: adminReviewStatusOverrides.get(r.id) || r.status }))
    .filter((r) => r.status === 'approved');
}

export async function listAdminReviews(statusFilter?: ReviewStatus | 'all'): Promise<ProductReview[]> {
  assertWooConfiguredInProd();
  let rawList: ProductReview[] = [];

  if (!isWooStoreConfigured()) {
    rawList = DEV_REVIEWS.map((r) => ({
      ...r,
      status: adminReviewStatusOverrides.get(r.id) || r.status,
    }));
  } else if (isWooRestConfigured()) {
    try {
      const { data } = await wooRestRequest<WooRawReview[]>('products/reviews', {
        query: {
          status: statusFilter && statusFilter !== 'all' ? statusFilter : 'any',
          per_page: 50,
        },
      });
      rawList = data.map(mapReview);
    } catch {
      rawList = [];
    }
  } else {
    try {
      const { data } = await wooStoreApiRequest<WooRawReview[]>('products/reviews', {
        query: { per_page: 40 },
      });
      rawList = data.map((r) => {
        const mapped = mapReview(r);
        return {
          ...mapped,
          status: adminReviewStatusOverrides.get(mapped.id) || mapped.status,
        };
      });
    } catch {
      rawList = [];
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
