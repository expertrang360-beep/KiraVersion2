import { catalogCache } from '../cache';
import {
  assertWooConfiguredInProd,
  isWooRestConfigured,
  isWooStoreConfigured,
  resolveWooMediaUrl,
} from '../config';
import { DEV_CATEGORIES } from '../devFixtures';
import { wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizePlainText, stripHtmlToText } from '../security';
import type { ProductCategory } from '../../src/types/commerce';
import { isCategoryHidden } from './categoryVisibilityService';

interface WooRawCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  count: number;
  parent: number;
  image?: { id: number; src: string; alt: string } | null;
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

function mapWooCategory(raw: WooRawCategory): ProductCategory {
  return {
    id: raw.id,
    name: decodeHtmlEntities(sanitizePlainText(raw.name, 120)),
    slug: sanitizePlainText(raw.slug, 120),
    description: decodeHtmlEntities(stripHtmlToText(raw.description)),
    count: Number(raw.count || 0),
    parent: Number(raw.parent || 0),
    image: raw.image
      ? {
          id: raw.image.id,
          src: resolveWooMediaUrl(raw.image.src),
          alt: decodeHtmlEntities(sanitizePlainText(raw.image.alt || raw.name, 180)),
        }
      : null,
  };
}

const MAX_IMAGE_ENRICH_CONCURRENCY = 4;

async function enrichMissingCategoryImages(
  categories: ProductCategory[]
): Promise<ProductCategory[]> {
  const missing = categories.filter((c) => !c.image?.src && c.count > 0).slice(0, 12);
  if (missing.length === 0) return categories;

  const foundImages = new Map<number, { id: number; src: string; alt: string }>();

  for (let i = 0; i < missing.length; i += MAX_IMAGE_ENRICH_CONCURRENCY) {
    const batch = missing.slice(i, i + MAX_IMAGE_ENRICH_CONCURRENCY);
    await Promise.allSettled(
      batch.map(async (cat) => {
        try {
          const { data } = await wooStoreApiRequest<
            Array<{ name?: string; images?: Array<{ id?: number; src?: string; alt?: string }> }>
          >('products', {
            query: { category: String(cat.id), per_page: 1 },
            timeoutMs: 3500,
          });
          const firstImg = Array.isArray(data) ? data[0]?.images?.[0] : undefined;
          if (firstImg?.src) {
            foundImages.set(cat.id, {
              id: Number(firstImg.id || 0),
              src: resolveWooMediaUrl(firstImg.src),
              alt: decodeHtmlEntities(sanitizePlainText(firstImg.alt || cat.name, 180)),
            });
          }
        } catch {
          // leave image null if upstream lookup fails or times out
        }
      })
    );
  }

  if (foundImages.size === 0) return categories;
  return categories.map((cat) => {
    const img = foundImages.get(cat.id);
    return img ? { ...cat, image: img } : cat;
  });
}

let inflightCategories: Promise<ProductCategory[]> | null = null;

function filterVisibleCategories(
  categories: ProductCategory[],
  includeHidden?: boolean
): ProductCategory[] {
  if (includeHidden) return categories;
  return categories.filter((c) => !isCategoryHidden(c));
}

export async function listCategories(options?: {
  includeHidden?: boolean;
}): Promise<ProductCategory[]> {
  assertWooConfiguredInProd();
  if (!isWooStoreConfigured()) {
    return filterVisibleCategories(DEV_CATEGORIES, options?.includeHidden);
  }

  const cached = catalogCache.get<ProductCategory[]>('categories:all');
  if (cached && cached.length > 0) {
    return filterVisibleCategories(cached, options?.includeHidden);
  }

  if (inflightCategories) {
    const all = await inflightCategories;
    return filterVisibleCategories(all, options?.includeHidden);
  }

  inflightCategories = (async () => {
    try {
      let rawCategories: WooRawCategory[] = [];
      if (isWooRestConfigured()) {
        try {
          const { data } = await wooRestRequest<WooRawCategory[]>('products/categories', {
            query: { per_page: 100, hide_empty: true },
          });
          if (Array.isArray(data) && data.length > 0) {
            rawCategories = data;
          }
        } catch {
          // fall through to Store API
        }
      }

      if (!rawCategories.length) {
        try {
          const { data } = await wooStoreApiRequest<WooRawCategory[]>('products/categories', {
            query: { per_page: 100 },
            timeoutMs: 6500,
          });
          if (Array.isArray(data) && data.length > 0) {
            rawCategories = data;
          }
        } catch {
          // fall back to DEV_CATEGORIES
        }
      }

      if (!rawCategories.length) {
        catalogCache.set('categories:all', DEV_CATEGORIES, 1000 * 60 * 30);
        return DEV_CATEGORIES;
      }

      const mapped = rawCategories
        .filter((cat) => cat.slug !== 'uncategorized' && cat.count > 0)
        .map(mapWooCategory);

      const enriched = await enrichMissingCategoryImages(mapped);
      const sorted = enriched.sort((a, b) => {
        const imgDiff = Number(Boolean(b.image?.src)) - Number(Boolean(a.image?.src));
        if (imgDiff !== 0) return imgDiff;
        return b.count - a.count;
      });

      const finalCategories = sorted.length > 0 ? sorted : DEV_CATEGORIES;
      catalogCache.set('categories:all', finalCategories, 1000 * 60 * 30);
      return finalCategories;
    } catch {
      return DEV_CATEGORIES;
    } finally {
      inflightCategories = null;
    }
  })();

  const all = await inflightCategories;
  return filterVisibleCategories(all, options?.includeHidden);
}

export async function getCategoryBySlug(
  slug: string,
  options?: { includeHidden?: boolean }
): Promise<ProductCategory | null> {
  const cleanSlug = sanitizePlainText(slug, 120);
  if (!cleanSlug) return null;
  const all = await listCategories({ includeHidden: options?.includeHidden });
  return all.find((c) => c.slug === cleanSlug) || null;
}
