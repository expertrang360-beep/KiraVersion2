import { catalogCache } from '../cache';
import { assertWooConfiguredInProd, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { DEV_CATEGORIES } from '../devFixtures';
import { wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizePlainText, stripHtmlToText } from '../security';
import type { ProductCategory } from '../../src/types/commerce';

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
          src: raw.image.src,
          alt: decodeHtmlEntities(sanitizePlainText(raw.image.alt || raw.name, 180)),
        }
      : null,
  };
}

let inflightCategories: Promise<ProductCategory[]> | null = null;

export async function listCategories(): Promise<ProductCategory[]> {
  assertWooConfiguredInProd();
  if (!isWooStoreConfigured()) {
    return DEV_CATEGORIES;
  }

  const cached = catalogCache.get<ProductCategory[]>('categories:all');
  if (cached) return cached;

  if (inflightCategories) return inflightCategories;

  inflightCategories = (async () => {
    try {
      let rawCategories: WooRawCategory[];
      if (isWooRestConfigured()) {
        try {
          const { data } = await wooRestRequest<WooRawCategory[]>('products/categories', {
            query: { per_page: 100, hide_empty: true },
          });
          rawCategories = data;
        } catch {
          const { data } = await wooStoreApiRequest<WooRawCategory[]>('products/categories', {
            query: { per_page: 100 },
          });
          rawCategories = data;
        }
      } else {
        const { data } = await wooStoreApiRequest<WooRawCategory[]>('products/categories', {
          query: { per_page: 100 },
        });
        rawCategories = data;
      }

      const mapped = rawCategories
        .filter((cat) => cat.slug !== 'uncategorized' && cat.count > 0)
        .map(mapWooCategory)
        .sort((a, b) => {
          const imgDiff = Number(Boolean(b.image?.src)) - Number(Boolean(a.image?.src));
          if (imgDiff !== 0) return imgDiff;
          return b.count - a.count;
        });

      catalogCache.set('categories:all', mapped, 1000 * 60 * 15);
      return mapped;
    } finally {
      inflightCategories = null;
    }
  })();

  return inflightCategories;
}

export async function getCategoryBySlug(slug: string): Promise<ProductCategory | null> {
  const cleanSlug = sanitizePlainText(slug, 120);
  if (!cleanSlug) return null;
  const all = await listCategories();
  return all.find((c) => c.slug === cleanSlug) || null;
}
