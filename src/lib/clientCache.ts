import type { Product, ProductReview } from '../types/commerce';
import { apiRequest } from './apiClient';

const STORAGE_PREFIX = 'kira_cache_v2:';
const INDEX_STORAGE_KEY = 'kira_cache_v2:_index';
const MAX_STORAGE_KEYS = 75;

interface StoredCacheEnvelope<T> {
  data: T;
  savedAt: number;
  ttlMs: number;
}

export interface ProductDetailBundle {
  product: Product;
  related: Product[];
  reviews: ProductReview[];
}

const memoryCache = new Map<string, StoredCacheEnvelope<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

function readIndex(): string[] {
  try {
    const raw = localStorage.getItem(INDEX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndex(keys: string[]): void {
  try {
    localStorage.setItem(INDEX_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // ignore storage quota errors
  }
}

export function getCacheEntry<T>(key: string): { data: T; isFresh: boolean } | null {
  const now = Date.now();
  const inMem = memoryCache.get(key) as StoredCacheEnvelope<T> | undefined;
  if (inMem) {
    const isEmptyProductList =
      Array.isArray((inMem.data as { products?: unknown[] })?.products) &&
      (inMem.data as { products: unknown[] }).products.length === 0;
    const isEmptyCategoryList =
      Array.isArray((inMem.data as { categories?: unknown[] })?.categories) &&
      (inMem.data as { categories: unknown[] }).categories.length === 0;
    return {
      data: inMem.data,
      isFresh: !isEmptyProductList && !isEmptyCategoryList && (now - inMem.savedAt < inMem.ttlMs),
    };
  }

  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCacheEnvelope<T>;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    memoryCache.set(key, parsed);
    const isEmptyProductList =
      Array.isArray((parsed.data as { products?: unknown[] })?.products) &&
      (parsed.data as { products: unknown[] }).products.length === 0;
    const isEmptyCategoryList =
      Array.isArray((parsed.data as { categories?: unknown[] })?.categories) &&
      (parsed.data as { categories: unknown[] }).categories.length === 0;
    return {
      data: parsed.data,
      isFresh: !isEmptyProductList && !isEmptyCategoryList && (now - parsed.savedAt < (parsed.ttlMs || 1000 * 60 * 10)),
    };
  } catch {
    return null;
  }
}

export function setCacheEntry<T>(key: string, data: T, ttlMs = 1000 * 60 * 10): void {
  // Never persist an empty product or category list as long-lived cache
  const isEmptyProductList =
    Array.isArray((data as { products?: unknown[] })?.products) &&
    (data as { products: unknown[] }).products.length === 0;
  const isEmptyCategoryList =
    Array.isArray((data as { categories?: unknown[] })?.categories) &&
    (data as { categories: unknown[] }).categories.length === 0;
  if (isEmptyProductList || isEmptyCategoryList) {
    return;
  }

  const envelope: StoredCacheEnvelope<T> = {
    data,
    savedAt: Date.now(),
    ttlMs,
  };
  memoryCache.set(key, envelope);

  try {
    const fullKey = `${STORAGE_PREFIX}${key}`;
    localStorage.setItem(fullKey, JSON.stringify(envelope));

    const index = readIndex().filter((k) => k !== key);
    index.push(key);
    while (index.length > MAX_STORAGE_KEYS) {
      const oldest = index.shift();
      if (oldest) {
        memoryCache.delete(oldest);
        localStorage.removeItem(`${STORAGE_PREFIX}${oldest}`);
      }
    }
    writeIndex(index);
  } catch {
    // On storage quota exceeded, evict half of oldest entries and retry once
    try {
      const index = readIndex();
      const dropCount = Math.max(5, Math.ceil(index.length / 2));
      const kept = index.slice(dropCount);
      for (const oldKey of index.slice(0, dropCount)) {
        memoryCache.delete(oldKey);
        localStorage.removeItem(`${STORAGE_PREFIX}${oldKey}`);
      }
      writeIndex([...kept, key]);
      localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(envelope));
    } catch {
      // Ignore if storage is disabled/full
    }
  }
}

export function seedProductCache(products: Product[]): void {
  for (const product of products) {
    if (!product || !product.id) continue;
    setCacheEntry(`product:id:${product.id}`, product, 1000 * 60 * 20);
    if (product.slug) {
      setCacheEntry(`product:slug:${product.slug}`, product, 1000 * 60 * 20);
    }
  }
}

export function getCachedProductBySlug(slug: string): Product | null {
  const detailBundle = getCacheEntry<ProductDetailBundle>(`product-detail:${slug}`);
  if (detailBundle?.data?.product) {
    return detailBundle.data.product;
  }
  const summary = getCacheEntry<Product>(`product:slug:${slug}`);
  return summary?.data || null;
}

export function getCachedProductById(id: number): Product | null {
  const entry = getCacheEntry<Product>(`product:id:${id}`);
  return entry?.data || null;
}

export async function cachedApiFetch<T>(
  cacheKey: string,
  url: string,
  options: {
    ttlMs?: number;
    onUpdate?: (data: T) => void;
    forceRefresh?: boolean;
  } = {}
): Promise<T> {
  const ttlMs = options.ttlMs ?? 1000 * 60 * 10;
  const cached = options.forceRefresh ? null : getCacheEntry<T>(cacheKey);

  const hasEmptyProducts =
    Array.isArray((cached?.data as { products?: unknown[] })?.products) &&
    (cached?.data as { products: unknown[] }).products.length === 0;
  const hasEmptyCategories =
    Array.isArray((cached?.data as { categories?: unknown[] })?.categories) &&
    (cached?.data as { categories: unknown[] }).categories.length === 0;

  if (cached?.isFresh && !hasEmptyProducts && !hasEmptyCategories) {
    return cached.data;
  }

  let inflight = inflightRequests.get(cacheKey) as Promise<T> | undefined;
  if (!inflight) {
    inflight = apiRequest<T>(url)
      .then((fresh) => {
        setCacheEntry(cacheKey, fresh, ttlMs);
        options.onUpdate?.(fresh);
        return fresh;
      })
      .finally(() => {
        inflightRequests.delete(cacheKey);
      });
    inflightRequests.set(cacheKey, inflight);
  } else if (options.onUpdate && cached && !hasEmptyProducts && !hasEmptyCategories) {
    inflight.then((fresh) => options.onUpdate?.(fresh)).catch(() => null);
  }

  if (cached && !hasEmptyProducts && !hasEmptyCategories) {
    // Return stale browser cache immediately while revalidating silently in the background
    inflight.catch(() => null);
    return cached.data;
  }

  return inflight;
}

export async function fetchProductDetailCached(
  slug: string,
  onUpdate?: (bundle: ProductDetailBundle) => void
): Promise<ProductDetailBundle> {
  const bundle = await cachedApiFetch<ProductDetailBundle>(
    `product-detail:${slug}`,
    `/api/products/${encodeURIComponent(slug)}`,
    {
      ttlMs: 1000 * 60 * 15,
      onUpdate: (fresh) => {
        if (fresh?.product) seedProductCache([fresh.product, ...(fresh.related || [])]);
        onUpdate?.(fresh);
      },
    }
  );
  if (bundle?.product) {
    seedProductCache([bundle.product, ...(bundle.related || [])]);
  }
  return bundle;
}

export function prefetchProductBySlug(slug: string): void {
  if (!slug) return;
  const existing = getCacheEntry<ProductDetailBundle>(`product-detail:${slug}`);
  if (existing?.isFresh) return;
  void fetchProductDetailCached(slug).catch(() => null);
}

export function clearClientCache(prefix?: string): number {
  let cleared = 0;
  for (const key of Array.from(memoryCache.keys())) {
    if (!prefix || key.startsWith(prefix)) {
      memoryCache.delete(key);
      cleared += 1;
    }
  }
  try {
    const index = readIndex();
    const kept: string[] = [];
    for (const key of index) {
      if (!prefix || key.startsWith(prefix)) {
        localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
      } else {
        kept.push(key);
      }
    }
    writeIndex(kept);
  } catch {
    // ignore storage errors
  }
  return cleared;
}
