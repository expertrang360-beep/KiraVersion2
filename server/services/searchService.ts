import { catalogCache } from '../cache';
import { isWooStoreConfigured } from '../config';
import { DEV_PRODUCTS } from '../devFixtures';
import { sanitizePlainText } from '../security';
import type {
  Product,
  ProductCategory,
  SearchSuggestionProduct,
  SearchSuggestionResponse,
} from '../../src/types/commerce';
import { getPopularTrackedQueries } from './analyticsService';
import { listCategories } from './categoryService';
import { filterHiddenCategoryProducts, isCategoryHidden } from './categoryVisibilityService';
import { listProducts } from './productService';
import { resolveSeoBaseUrl } from './seoService';

interface CatalogSearchIndex {
  products: Product[];
  categories: ProductCategory[];
  builtAt: number;
}

const INDEX_CACHE_KEY = 'search:catalog:index:v1';
const DEFAULT_POPULAR_QUERIES = [
  'halfcast',
  'glow oil',
  'whitening',
  'face cream',
  'shower gel',
  'serum',
  'organic powder',
  'stretch mark',
];

let inflightIndexBuild: Promise<CatalogSearchIndex> | null = null;

function tokenize(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

async function getCatalogSearchIndex(): Promise<CatalogSearchIndex> {
  const cached = catalogCache.get<CatalogSearchIndex>(INDEX_CACHE_KEY);
  if (cached) return cached;

  if (inflightIndexBuild) return inflightIndexBuild;

  inflightIndexBuild = (async (): Promise<CatalogSearchIndex> => {
    try {
      if (!isWooStoreConfigured()) {
        const categories = await listCategories().catch(() => []);
        const idx: CatalogSearchIndex = {
          products: DEV_PRODUCTS,
          categories,
          builtAt: Date.now(),
        };
        catalogCache.set(INDEX_CACHE_KEY, idx, 1000 * 60 * 10);
        return idx;
      }

      const [categories, firstPage] = await Promise.all([
        listCategories().catch(() => [] as ProductCategory[]),
        listProducts({ page: 1, perPage: 48, sort: 'bestselling' }).catch(() => null),
      ]);

      const byId = new Map<number, Product>();
      if (firstPage?.products?.length) {
        for (const p of firstPage.products) byId.set(p.id, p);

        const extraPages = Math.min(4, Math.max(1, firstPage.totalPages || 1));
        if (extraPages > 1) {
          const requests: Array<ReturnType<typeof listProducts>> = [];
          for (let page = 2; page <= extraPages; page++) {
            requests.push(listProducts({ page, perPage: 48, sort: 'bestselling' }));
          }
          const settled = await Promise.allSettled(requests);
          for (const res of settled) {
            if (res.status === 'fulfilled') {
              for (const p of res.value.products) {
                if (!byId.has(p.id)) byId.set(p.id, p);
              }
            }
          }
        }
      }

      const products = byId.size > 0 ? Array.from(byId.values()) : DEV_PRODUCTS;
      const idx: CatalogSearchIndex = {
        products,
        categories,
        builtAt: Date.now(),
      };
      catalogCache.set(INDEX_CACHE_KEY, idx, 1000 * 60 * 10);
      return idx;
    } finally {
      inflightIndexBuild = null;
    }
  })();

  return inflightIndexBuild;
}

function scoreProduct(product: Product, queryLower: string, tokens: string[]): number {
  const nameLower = product.name.toLowerCase();
  const skuLower = (product.sku || '').toLowerCase();
  const slugLower = product.slug.toLowerCase();
  const categoryText = product.categories.map((c) => c.name.toLowerCase()).join(' ');
  const summaryText = `${product.short_description || ''} ${product.ingredients || ''} ${product.usage_instructions || ''}`.toLowerCase();

  let score = 0;

  if (skuLower && skuLower === queryLower) {
    score += 140;
  } else if (skuLower && skuLower.includes(queryLower)) {
    score += 75;
  }

  if (nameLower === queryLower) {
    score += 120;
  } else if (nameLower.startsWith(queryLower)) {
    score += 65;
  } else if (nameLower.includes(queryLower)) {
    score += 45;
  }

  if (slugLower.includes(queryLower.replace(/\s+/g, '-'))) {
    score += 30;
  }

  let matchedTokenCount = 0;
  for (const token of tokens) {
    let tokenMatched = false;
    if (nameLower.includes(token)) {
      score += nameLower.startsWith(token) ? 26 : 18;
      tokenMatched = true;
    }
    if (skuLower.includes(token)) {
      score += 20;
      tokenMatched = true;
    }
    if (categoryText.includes(token)) {
      score += 14;
      tokenMatched = true;
    }
    if (summaryText.includes(token)) {
      score += 6;
      tokenMatched = true;
    }
    if (tokenMatched) matchedTokenCount += 1;
  }

  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 32;
  } else if (tokens.length > 0 && matchedTokenCount === 0 && score === 0) {
    return 0;
  }

  if (score === 0) return 0;

  if (product.stock_status === 'instock') score += 5;
  if (product.featured) score += 4;
  if (Number(product.average_rating) >= 4.5) score += 2;
  if ((product.total_sales || 0) > 0) {
    score += Math.min(8, Math.log10((product.total_sales || 0) + 1) * 3);
  }

  return score;
}

export function getPopularSearchSuggestions(categories: ProductCategory[] = []): string[] {
  const tracked = getPopularTrackedQueries(4);
  const catNames = categories
    .slice(0, 4)
    .map((c) => c.name.split('/')[0].trim().toLowerCase())
    .filter((n) => n.length >= 3);

  const merged: string[] = [];
  const seen = new Set<string>();
  for (const term of [...tracked, ...DEFAULT_POPULAR_QUERIES, ...catNames]) {
    const clean = term.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      merged.push(clean);
    }
    if (merged.length >= 8) break;
  }
  return merged;
}

export async function suggestCatalogSearch(
  rawQuery: string,
  limit = 6
): Promise<SearchSuggestionResponse> {
  const cleanQuery = sanitizePlainText(rawQuery, 120).trim();
  const index = await getCatalogSearchIndex();
  const visibleCategories = index.categories.filter((c) => !isCategoryHidden(c));
  const visibleProducts = filterHiddenCategoryProducts(index.products);
  const popularQueries = getPopularSearchSuggestions(visibleCategories);

  if (!cleanQuery || cleanQuery.length < 2) {
    return {
      query: cleanQuery,
      totalMatched: 0,
      products: [],
      categories: visibleCategories.slice(0, 4).map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        count: c.count,
      })),
      popularQueries,
    };
  }

  const queryLower = cleanQuery.toLowerCase();
  const tokens = tokenize(cleanQuery);

  let scoredProducts = visibleProducts
    .map((p) => ({ product: p, score: scoreProduct(p, queryLower, tokens) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  // If the cached catalog pages didn't catch a niche item, fall back to a fast live WooCommerce search
  if (scoredProducts.length === 0 && isWooStoreConfigured()) {
    try {
      const liveRes = await listProducts({ search: cleanQuery, perPage: limit });
      scoredProducts = filterHiddenCategoryProducts(liveRes.products).map((p, i) => ({
        product: p,
        score: 50 - i,
      }));
    } catch {
      // ignore transient fallback error
    }
  }

  const matchedCategories = visibleCategories
    .filter((c) => {
      const hay = `${c.name} ${c.slug} ${c.description}`.toLowerCase();
      return hay.includes(queryLower) || tokens.some((t) => hay.includes(t));
    })
    .slice(0, 4)
    .map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      count: c.count,
    }));

  const suggestions: SearchSuggestionProduct[] = scoredProducts.slice(0, limit).map(({ product }) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    price: product.price,
    regular_price: product.regular_price,
    on_sale: product.on_sale,
    stock_status: product.stock_status,
    image: product.images[0]?.src || '',
    category: product.categories[0]?.name || 'Skincare',
  }));

  return {
    query: cleanQuery,
    totalMatched: scoredProducts.length,
    products: suggestions,
    categories: matchedCategories,
    popularQueries,
  };
}

export async function buildOpenSearchSuggestions(
  rawQuery: string
): Promise<[string, string[], string[], string[]]> {
  const suggestion = await suggestCatalogSearch(rawQuery, 6);
  const baseUrl = resolveSeoBaseUrl();
  const names = suggestion.products.map((p) => p.name);
  const descriptions = suggestion.products.map((p) => `${p.category} · ₦${p.price}`);
  const urls = suggestion.products.map((p) => `${baseUrl}/product/${p.slug}`);
  return [suggestion.query, names, descriptions, urls];
}
