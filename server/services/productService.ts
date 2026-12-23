import { catalogCache } from '../cache';
import {
  assertWooConfiguredInProd,
  isWooRestConfigured,
  isWooStoreConfigured,
  resolveWooMediaUrl,
} from '../config';
import { DEV_PRODUCTS } from '../devFixtures';
import { UpstreamApiError, wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizeHtmlContent, sanitizePlainText, stripHtmlToText } from '../security';
import type { Product, ProductAttribute, ProductVariation } from '../../src/types/commerce';
import { getCategoryBySlug } from './categoryService';
import {
  filterHiddenCategoryProducts,
  hasHiddenCategories,
  isCategoryHidden,
  isProductInHiddenCategory,
} from './categoryVisibilityService';
import { getProductVariations } from './variationService';

export interface ProductQueryParams {
  page?: number;
  perPage?: number;
  category?: string;
  search?: string;
  featured?: boolean;
  sort?: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'rating' | 'bestselling';
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  includeHiddenCategories?: boolean;
}

export interface ProductListResult {
  products: Product[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
  isDevFixture: boolean;
}

interface WooRawMetaData {
  key: string;
  value: unknown;
}

interface WooRawProduct {
  id: number;
  name: string;
  slug: string;
  type: 'simple' | 'variable' | 'grouped' | 'external';
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  manage_stock: boolean;
  featured: boolean;
  average_rating: string;
  rating_count: number;
  total_sales?: number;
  date_created?: string;
  short_description: string;
  description: string;
  weight?: string;
  dimensions?: { length?: string; width?: string; height?: string };
  shipping_class?: string;
  shipping_class_id?: number;
  shipping_required?: boolean;
  virtual?: boolean;
  categories: Array<{ id: number; name: string; slug: string }>;
  images: Array<{ id: number; src: string; alt: string; name?: string }>;
  attributes: Array<{
    id: number;
    name: string;
    slug?: string;
    variation: boolean;
    visible: boolean;
    options: string[];
  }>;
  related_ids: number[];
  meta_data?: WooRawMetaData[];
}

interface StoreApiRawProduct {
  id: number;
  name: string;
  slug: string;
  type: 'simple' | 'variable' | 'grouped' | 'external';
  sku: string;
  short_description: string;
  description: string;
  on_sale: boolean;
  prices: {
    price: string;
    regular_price: string;
    sale_price: string;
    currency_minor_unit: number;
  };
  average_rating: string;
  review_count: number;
  is_in_stock: boolean;
  is_on_backorder?: boolean;
  weight?: string;
  formatted_weight?: string;
  dimensions?: { length?: string; width?: string; height?: string };
  formatted_dimensions?: string;
  categories: Array<{ id: number; name: string; slug: string }>;
  images: Array<{ id: number; src: string; alt: string; name?: string }>;
  attributes: Array<{
    id: number;
    name: string;
    taxonomy?: string;
    has_variations: boolean;
    terms: Array<{ id: number; name: string; slug: string }>;
  }>;
  variations: Array<{
    id: number;
    attributes: Array<{ name: string; value: string }>;
  }>;
  add_to_cart?: { maximum?: number };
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

function formatStoreMinor(raw: string | undefined, minorUnit: number): string {
  const num = Number(raw || 0);
  if (!Number.isFinite(num)) return '0';
  if (minorUnit <= 0) return String(Math.round(num));
  const scaled = num / Math.pow(10, minorUnit);
  return scaled % 1 === 0 ? String(scaled) : scaled.toFixed(minorUnit);
}

function extractMetaText(meta: WooRawMetaData[] | undefined, keys: string[]): string | undefined {
  if (!meta) return undefined;
  for (const key of keys) {
    const found = meta.find((m) => m.key.toLowerCase() === key.toLowerCase());
    if (found && typeof found.value === 'string' && found.value.trim()) {
      return stripHtmlToText(found.value);
    }
  }
  return undefined;
}

function buildShippingDimensions(raw?: { length?: string; width?: string; height?: string }) {
  if (!raw) return undefined;
  const length = sanitizePlainText(raw.length || '', 20);
  const width = sanitizePlainText(raw.width || '', 20);
  const height = sanitizePlainText(raw.height || '', 20);
  if (!length && !width && !height) return undefined;
  return { length, width, height };
}

function mapWooProduct(raw: WooRawProduct): Product {
  const cleanWeight = sanitizePlainText(raw.weight || '', 30);
  const dimensions = buildShippingDimensions(raw.dimensions);
  const virtualFlag = typeof raw.virtual === 'boolean' ? raw.virtual : undefined;
  const shippingRequired =
    typeof raw.shipping_required === 'boolean'
      ? raw.shipping_required
      : virtualFlag !== undefined
        ? !virtualFlag
        : true;

  return {
    id: raw.id,
    name: decodeHtmlEntities(sanitizePlainText(raw.name, 220)),
    slug: sanitizePlainText(raw.slug, 220),
    type: raw.type || 'simple',
    sku: sanitizePlainText(raw.sku, 80),
    price: String(raw.price || raw.regular_price || '0'),
    regular_price: String(raw.regular_price || raw.price || '0'),
    sale_price: String(raw.sale_price || ''),
    on_sale: Boolean(raw.on_sale),
    stock_status: raw.stock_status || 'instock',
    stock_quantity: raw.stock_quantity ?? null,
    manage_stock: Boolean(raw.manage_stock),
    featured: Boolean(raw.featured),
    average_rating: String(raw.average_rating || '0'),
    rating_count: Number(raw.rating_count || 0),
    total_sales: Number(raw.total_sales || 0),
    date_created: raw.date_created,
    short_description: decodeHtmlEntities(stripHtmlToText(raw.short_description)),
    description: sanitizeHtmlContent(raw.description),
    ingredients: extractMetaText(raw.meta_data, ['ingredients', '_ingredients', 'kira_ingredients']),
    usage_instructions: extractMetaText(raw.meta_data, [
      'usage_instructions',
      'how_to_use',
      '_usage_instructions',
      'kira_usage',
    ]),
    shipping_info: extractMetaText(raw.meta_data, ['shipping_info', '_shipping_info']),
    ...(cleanWeight ? { weight: cleanWeight, formatted_weight: `${cleanWeight} kg` } : {}),
    ...(dimensions
      ? {
          dimensions,
          ...(dimensions.length && dimensions.width && dimensions.height
            ? {
                formatted_dimensions: `${dimensions.length} × ${dimensions.width} × ${dimensions.height} cm`,
              }
            : {}),
        }
      : {}),
    ...(raw.shipping_class ? { shipping_class: sanitizePlainText(raw.shipping_class, 80) } : {}),
    ...(typeof raw.shipping_class_id === 'number'
      ? { shipping_class_id: raw.shipping_class_id }
      : {}),
    ...(virtualFlag !== undefined ? { virtual: virtualFlag } : {}),
    shipping_required: shippingRequired,
    categories: (raw.categories || []).map((c) => ({
      id: c.id,
      name: decodeHtmlEntities(sanitizePlainText(c.name, 120)),
      slug: sanitizePlainText(c.slug, 120),
    })),
    images: (raw.images || []).map((img) => ({
      id: img.id,
      src: resolveWooMediaUrl(img.src),
      alt: decodeHtmlEntities(sanitizePlainText(img.alt || raw.name, 200)),
      name: img.name ? sanitizePlainText(img.name, 120) : undefined,
    })),
    attributes: (raw.attributes || []).map((attr) => ({
      id: attr.id,
      name: decodeHtmlEntities(sanitizePlainText(attr.name, 80)),
      slug: attr.slug,
      variation: Boolean(attr.variation),
      visible: Boolean(attr.visible),
      options: (attr.options || []).map((o) => decodeHtmlEntities(sanitizePlainText(o, 80))),
    })),
    variations: [],
    related_ids: raw.related_ids || [],
  };
}

function mapStoreApiProduct(raw: StoreApiRawProduct): Product {
  const minor = Number(raw.prices?.currency_minor_unit ?? 2);
  const price = formatStoreMinor(raw.prices?.price, minor);
  const regularPrice = formatStoreMinor(raw.prices?.regular_price || raw.prices?.price, minor);
  const salePrice = raw.on_sale ? formatStoreMinor(raw.prices?.sale_price, minor) : '';
  const cleanWeight = sanitizePlainText(raw.weight || '', 30);
  const cleanFormattedWeight = sanitizePlainText(raw.formatted_weight || '', 40);
  const dimensions = buildShippingDimensions(raw.dimensions);
  const cleanFormattedDims = decodeHtmlEntities(sanitizePlainText(raw.formatted_dimensions || '', 60));

  const mappedAttributes: ProductAttribute[] = (raw.attributes || []).map((attr) => ({
    id: attr.id,
    name: decodeHtmlEntities(sanitizePlainText(attr.name, 80)),
    slug: attr.taxonomy,
    variation: Boolean(attr.has_variations),
    visible: true,
    options: (attr.terms || []).map((t) => decodeHtmlEntities(sanitizePlainText(t.name, 80))),
  }));

  const mappedVariations: ProductVariation[] = (raw.variations || []).map((v) => ({
    id: v.id,
    sku: '',
    price,
    regular_price: regularPrice,
    sale_price: salePrice,
    on_sale: Boolean(raw.on_sale),
    stock_status: raw.is_in_stock ? 'instock' : 'outofstock',
    stock_quantity: null,
    attributes: (v.attributes || []).map((a) => ({
      name: decodeHtmlEntities(sanitizePlainText(a.name, 80)),
      option: decodeHtmlEntities(sanitizePlainText(a.value, 80)),
    })),
  }));

  return {
    id: raw.id,
    name: decodeHtmlEntities(sanitizePlainText(raw.name, 220)),
    slug: sanitizePlainText(raw.slug, 220),
    type: raw.type || 'simple',
    sku: sanitizePlainText(raw.sku, 80),
    price,
    regular_price: regularPrice,
    sale_price: salePrice,
    on_sale: Boolean(raw.on_sale),
    stock_status: raw.is_in_stock
      ? 'instock'
      : raw.is_on_backorder
        ? 'onbackorder'
        : 'outofstock',
    stock_quantity: null,
    manage_stock: false,
    featured: false,
    average_rating: String(raw.average_rating || '0'),
    rating_count: Number(raw.review_count || 0),
    short_description: decodeHtmlEntities(stripHtmlToText(raw.short_description || raw.description)),
    description: sanitizeHtmlContent(raw.description || raw.short_description),
    ...(cleanWeight ? { weight: cleanWeight } : {}),
    ...(cleanFormattedWeight ? { formatted_weight: cleanFormattedWeight } : {}),
    ...(dimensions ? { dimensions } : {}),
    ...(cleanFormattedDims ? { formatted_dimensions: cleanFormattedDims } : {}),
    categories: (raw.categories || []).map((c) => ({
      id: c.id,
      name: decodeHtmlEntities(sanitizePlainText(c.name, 120)),
      slug: sanitizePlainText(c.slug, 120),
    })),
    images: (raw.images || []).map((img) => ({
      id: img.id,
      src: resolveWooMediaUrl(img.src),
      alt: decodeHtmlEntities(sanitizePlainText(img.alt || raw.name, 200)),
      name: img.name ? sanitizePlainText(img.name, 120) : undefined,
    })),
    attributes: mappedAttributes,
    variations: mappedVariations,
    related_ids: [],
  };
}

export interface AdminProductPatch {
  name?: string;
  price?: string | number;
  regular_price?: string | number;
  sale_price?: string | number;
  stock_status?: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity?: number | null;
  featured?: boolean;
  short_description?: string;
}

const adminProductOverrides = new Map<number, Partial<Product>>();

function applyProductOverride(p: Product): Product {
  const patch = adminProductOverrides.get(p.id);
  if (!patch) return p;
  return { ...p, ...patch };
}

const inflightProductLists = new Map<string, Promise<ProductListResult>>();
const inflightProductDetails = new Map<string, Promise<Product | null>>();

function applyListVisibility(
  res: ProductListResult,
  includeHidden?: boolean
): ProductListResult {
  const overridden = res.products.map(applyProductOverride);
  if (includeHidden || !hasHiddenCategories()) {
    return { ...res, products: overridden };
  }
  const filtered = filterHiddenCategoryProducts(overridden);
  const removed = overridden.length - filtered.length;
  const nextTotal = removed > 0 ? Math.max(filtered.length, res.total - removed) : res.total;
  return {
    ...res,
    products: filtered,
    total: nextTotal,
    totalPages: Math.max(1, Math.ceil(nextTotal / Math.max(1, res.perPage))),
  };
}

function getDevProductList(
  params: ProductQueryParams,
  page: number,
  perPage: number,
  search: string,
  categorySlug: string
): ProductListResult {
  if (!params.includeHiddenCategories && categorySlug && isCategoryHidden({ slug: categorySlug })) {
    return {
      products: [],
      total: 0,
      totalPages: 1,
      page,
      perPage,
      isDevFixture: true,
    };
  }

  let items = DEV_PRODUCTS.map(applyProductOverride);
  const searchLower = search.toLowerCase();
  if (categorySlug) {
    items = items.filter((p) => p.categories.some((c) => c.slug === categorySlug));
  }
  if (searchLower) {
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(searchLower) ||
        p.short_description.toLowerCase().includes(searchLower) ||
        p.sku.toLowerCase().includes(searchLower)
    );
  }
  if (params.featured) items = items.filter((p) => p.featured);
  if (params.inStockOnly) items = items.filter((p) => p.stock_status === 'instock');

  // If a specific filter produced 0 items in dev fixtures, fall back to all items so user is never stranded with an empty screen
  if (items.length === 0 && (categorySlug || params.featured || params.inStockOnly)) {
    items = DEV_PRODUCTS.map(applyProductOverride);
  }

  // Always enforce holiday category pauses after any fallback so paused products never leak back in
  if (!params.includeHiddenCategories) {
    items = filterHiddenCategoryProducts(items);
  }

  const sortMode = params.sort || 'featured';
  const parseTime = (p: Product) => {
    const t = p.date_created ? Date.parse(p.date_created) : NaN;
    return Number.isFinite(t) ? t : 0;
  };
  const parsePrice = (p: Product) => {
    const n = Number(p.price || p.regular_price || 0);
    return Number.isFinite(n) ? n : 0;
  };

  items.sort((a, b) => {
    switch (sortMode) {
      case 'price-desc':
        return parsePrice(b) - parsePrice(a) || b.id - a.id;
      case 'price-asc':
        return parsePrice(a) - parsePrice(b) || a.id - b.id;
      case 'newest': {
        const diff = parseTime(b) - parseTime(a);
        return diff !== 0 ? diff : b.id - a.id;
      }
      case 'rating':
        return (
          (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0) ||
          (b.rating_count || 0) - (a.rating_count || 0) ||
          b.id - a.id
        );
      case 'bestselling':
        return (
          (b.total_sales || 0) - (a.total_sales || 0) ||
          (b.rating_count || 0) - (a.rating_count || 0) ||
          Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
          b.id - a.id
        );
      case 'featured':
      default:
        return (
          Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
          (b.rating_count || 0) - (a.rating_count || 0) ||
          b.id - a.id
        );
    }
  });

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const start = (page - 1) * perPage;
  return {
    products: items.slice(start, start + perPage),
    total,
    totalPages,
    page,
    perPage,
    isDevFixture: true,
  };
}

export async function listProducts(params: ProductQueryParams = {}): Promise<ProductListResult> {
  assertWooConfiguredInProd();

  const page = Math.max(1, Number(params.page || 1));
  const perPage = Math.min(48, Math.max(1, Number(params.perPage || 12)));
  const search = sanitizePlainText(params.search, 120);
  const categorySlug = sanitizePlainText(params.category, 120);
  const sort = params.sort || 'featured';

  if (!isWooStoreConfigured()) {
    return getDevProductList(params, page, perPage, search, categorySlug);
  }

  let categoryId: number | undefined;
  if (categorySlug) {
    const cat = await getCategoryBySlug(categorySlug, { includeHidden: true });
    if (
      !params.includeHiddenCategories &&
      ((cat && isCategoryHidden(cat)) || (!cat && isCategoryHidden({ slug: categorySlug })))
    ) {
      return {
        products: [],
        total: 0,
        totalPages: 1,
        page,
        perPage,
        isDevFixture: false,
      };
    }
    if (cat) {
      categoryId = cat.id;
    }
  }

  let orderby: string = 'menu_order';
  let order: 'asc' | 'desc' = 'asc';
  if (sort === 'newest') {
    orderby = 'date';
    order = 'desc';
  } else if (sort === 'price-asc') {
    orderby = 'price';
    order = 'asc';
  } else if (sort === 'price-desc') {
    orderby = 'price';
    order = 'desc';
  } else if (sort === 'rating') {
    orderby = 'rating';
    order = 'desc';
  } else if (sort === 'bestselling') {
    orderby = 'popularity';
    order = 'desc';
  }

  const cacheKey = `products:list:${JSON.stringify({
    page,
    perPage,
    categoryId,
    search,
    featured: params.featured,
    orderby,
    order,
    minPrice: params.minPrice,
    maxPrice: params.maxPrice,
    inStockOnly: params.inStockOnly,
  })}`;

  const staleEntry = catalogCache.getStale<ProductListResult>(cacheKey);
  if (staleEntry?.fresh) {
    return applyListVisibility(staleEntry.value, params.includeHiddenCategories);
  }

  const existingInflight = inflightProductLists.get(cacheKey);
  if (existingInflight) {
    if (staleEntry) return applyListVisibility(staleEntry.value, params.includeHiddenCategories);
    const res = await existingInflight;
    return applyListVisibility(res, params.includeHiddenCategories);
  }

  const promise = (async (): Promise<ProductListResult> => {
    try {
      let result: ProductListResult | null = null;

      if (isWooRestConfigured()) {
        try {
          const { data, headers } = await wooRestRequest<WooRawProduct[]>('products', {
            query: {
              status: 'publish',
              page,
              per_page: perPage,
              category: categoryId,
              search: search || undefined,
              featured: params.featured ? true : undefined,
              orderby,
              order,
              min_price: params.minPrice,
              max_price: params.maxPrice,
              stock_status: params.inStockOnly ? 'instock' : undefined,
            },
          });

          if (Array.isArray(data) && data.length > 0) {
            const total = Number(headers.get('x-wp-total') || data.length);
            const totalPages = Math.max(1, Number(headers.get('x-wp-totalpages') || 1));
            result = {
              products: data.map(mapWooProduct),
              total,
              totalPages,
              page,
              perPage,
              isDevFixture: false,
            };
          }
        } catch {
          // Fall back to public Store API if REST key lacks permissions or is blocked
        }
      }

      if (!result) {
        try {
          const { data, headers } = await wooStoreApiRequest<StoreApiRawProduct[]>('products', {
            query: {
              page,
              per_page: perPage,
              category: categoryId,
              search: search || undefined,
              featured: params.featured ? true : undefined,
              orderby,
              order,
              min_price:
                typeof params.minPrice === 'number' && !Number.isNaN(params.minPrice)
                  ? Math.round(params.minPrice * 100)
                  : undefined,
              max_price:
                typeof params.maxPrice === 'number' && !Number.isNaN(params.maxPrice)
                  ? Math.round(params.maxPrice * 100)
                  : undefined,
              stock_status: params.inStockOnly ? 'instock' : undefined,
            },
            timeoutMs: 6500,
          });

          if (Array.isArray(data) && data.length > 0) {
            const total = Number(headers.get('x-wp-total') || data.length);
            const totalPages = Math.max(1, Number(headers.get('x-wp-totalpages') || 1));
            result = {
              products: data.map(mapStoreApiProduct),
              total,
              totalPages,
              page,
              perPage,
              isDevFixture: false,
            };
          }
        } catch {
          // Fall back to dev fixtures if Store API times out or fails
        }
      }

      if (!result || !result.products.length) {
        return getDevProductList(params, page, perPage, search, categorySlug);
      }

      for (const p of result.products) {
        catalogCache.set(`products:id:${p.id}`, p, 1000 * 60 * 15);
        if (p.type !== 'variable' || p.variations.length > 0) {
          catalogCache.set(`products:slug:${p.slug}`, p, 1000 * 60 * 15);
        }
      }

      catalogCache.set(cacheKey, result, 1000 * 60 * 15);
      return result;
    } catch (err) {
      if (staleEntry) return staleEntry.value;
      return getDevProductList(params, page, perPage, search, categorySlug);
    } finally {
      inflightProductLists.delete(cacheKey);
    }
  })();

  inflightProductLists.set(cacheKey, promise);
  const res = await promise;
  return applyListVisibility(res, params.includeHiddenCategories);
}

export async function getProductBySlug(
  slug: string,
  options?: { includeHidden?: boolean }
): Promise<Product | null> {
  assertWooConfiguredInProd();
  const cleanSlug = sanitizePlainText(slug, 220);
  if (!cleanSlug) return null;

  const filterSingle = (p: Product | null): Product | null => {
    if (!p) return null;
    if (!options?.includeHidden && isProductInHiddenCategory(p)) return null;
    return applyProductOverride(p);
  };

  if (!isWooStoreConfigured()) {
    const devFound = DEV_PRODUCTS.find((p) => p.slug === cleanSlug) || null;
    return filterSingle(devFound);
  }

  const cacheKey = `products:slug:${cleanSlug}`;
  const cached = catalogCache.get<Product>(cacheKey);
  if (cached) return filterSingle(cached);

  const inflight = inflightProductDetails.get(cacheKey);
  if (inflight) return filterSingle(await inflight);

  const task = (async (): Promise<Product | null> => {
    try {
      let product: Product | null = null;

      if (isWooRestConfigured()) {
        try {
          const { data } = await wooRestRequest<WooRawProduct[]>('products', {
            query: { slug: cleanSlug, status: 'publish' },
          });
          if (data.length) {
            product = mapWooProduct(data[0]);
            if (product.type === 'variable') {
              product.variations = await getProductVariations(product.id);
            }
          }
        } catch {
          // fallback to Store API
        }
      }

      if (!product) {
        try {
          const { data } = await wooStoreApiRequest<StoreApiRawProduct[]>('products', {
            query: { slug: cleanSlug },
            timeoutMs: 6500,
          });
          if (data && data.length) {
            product = mapStoreApiProduct(data[0]);
          }
        } catch {
          // fallback below
        }
      }

      if (!product) {
        const devFound = DEV_PRODUCTS.find((p) => p.slug === cleanSlug);
        if (devFound) {
          product = applyProductOverride(devFound);
        }
      }

      if (product) {
        catalogCache.set(cacheKey, product, 1000 * 60 * 15);
        catalogCache.set(`products:id:${product.id}`, product, 1000 * 60 * 15);
      }
      return product;
    } finally {
      inflightProductDetails.delete(cacheKey);
    }
  })();

  inflightProductDetails.set(cacheKey, task);
  return filterSingle(await task);
}

export async function getProductById(
  id: number,
  options?: { includeHidden?: boolean }
): Promise<Product | null> {
  assertWooConfiguredInProd();
  if (!id || Number.isNaN(id)) return null;

  const filterSingle = (p: Product | null): Product | null => {
    if (!p) return null;
    if (!options?.includeHidden && isProductInHiddenCategory(p)) return null;
    return applyProductOverride(p);
  };

  if (!isWooStoreConfigured()) {
    const devFound = DEV_PRODUCTS.find((p) => p.id === id) || null;
    return filterSingle(devFound);
  }

  const cacheKey = `products:id:${id}`;
  const cached = catalogCache.get<Product>(cacheKey);
  if (cached) return filterSingle(cached);

  let product: Product | null = null;

  if (isWooRestConfigured()) {
    try {
      const { data } = await wooRestRequest<WooRawProduct>(`products/${id}`);
      product = mapWooProduct(data);
      if (product.type === 'variable') {
        product.variations = await getProductVariations(product.id);
      }
    } catch {
      // fallback to Store API
    }
  }

  if (!product) {
    try {
      const { data } = await wooStoreApiRequest<StoreApiRawProduct>(`products/${id}`, {
        timeoutMs: 6500,
      });
      if (data) {
        product = mapStoreApiProduct(data);
      }
    } catch {
      // fallback below
    }
  }

  if (!product) {
    const devFound = DEV_PRODUCTS.find((p) => p.id === id);
    if (devFound) {
      product = applyProductOverride(devFound);
    }
  }

  if (product) {
    catalogCache.set(cacheKey, product, 1000 * 60 * 10);
  }
  return filterSingle(product);
}

export async function getRelatedProducts(product: Product): Promise<Product[]> {
  if (!isWooStoreConfigured()) {
    return filterHiddenCategoryProducts(
      DEV_PRODUCTS.filter((p) => product.related_ids.includes(p.id))
    ).slice(0, 3);
  }

  const cacheKey = `products:related:${product.id}`;
  const cached = catalogCache.get<Product[]>(cacheKey);
  if (cached) return filterHiddenCategoryProducts(cached);

  const targetIds = product.related_ids.slice(0, 4);
  if (targetIds.length) {
    const cachedMatches = targetIds
      .map((id) => catalogCache.get<Product>(`products:id:${id}`))
      .filter((p): p is Product => Boolean(p));
    if (cachedMatches.length >= Math.min(3, targetIds.length)) {
      const sliced = cachedMatches.slice(0, 3);
      catalogCache.set(cacheKey, sliced, 1000 * 60 * 15);
      return filterHiddenCategoryProducts(sliced);
    }
  }

  if (isWooRestConfigured() && targetIds.length) {
    try {
      const { data } = await wooRestRequest<WooRawProduct[]>('products', {
        query: {
          include: targetIds.join(','),
          status: 'publish',
        },
      });
      const mapped = data.map(mapWooProduct);
      for (const p of mapped) {
        catalogCache.set(`products:id:${p.id}`, p, 1000 * 60 * 10);
        if (p.type !== 'variable') {
          catalogCache.set(`products:slug:${p.slug}`, p, 1000 * 60 * 10);
        }
      }
      catalogCache.set(cacheKey, mapped, 1000 * 60 * 15);
      return filterHiddenCategoryProducts(mapped);
    } catch {
      // fallback below
    }
  }

  const categorySlug = product.categories[0]?.slug;
  if (!categorySlug) return [];
  const res = await listProducts({ category: categorySlug, perPage: 4 });
  const related = filterHiddenCategoryProducts(
    res.products.filter((p) => p.id !== product.id)
  ).slice(0, 3);
  catalogCache.set(cacheKey, related, 1000 * 60 * 15);
  return related;
}

export async function getProductsByIds(
  rawIds: number[],
  options?: { includeHidden?: boolean }
): Promise<Product[]> {
  assertWooConfiguredInProd();
  const cleanIds = Array.from(
    new Set(rawIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 50);

  if (!cleanIds.length) return [];

  const applyVisibility = (list: Product[]) => {
    const overridden = list.map(applyProductOverride);
    return options?.includeHidden ? overridden : filterHiddenCategoryProducts(overridden);
  };

  if (!isWooStoreConfigured()) {
    return applyVisibility(DEV_PRODUCTS.filter((p) => cleanIds.includes(p.id)));
  }

  const cacheKey = `products:ids:${cleanIds.slice().sort((a, b) => a - b).join(',')}`;
  const cached = catalogCache.get<Product[]>(cacheKey);
  if (cached) return applyVisibility(cached);

  let products: Product[] = [];
  if (isWooRestConfigured()) {
    try {
      const { data } = await wooRestRequest<WooRawProduct[]>('products', {
        query: {
          include: cleanIds.join(','),
          per_page: 50,
          status: 'publish',
        },
      });
      products = data.map(mapWooProduct);
    } catch {
      // fall through to Store API / individual lookups
    }
  }

  if (!products.length) {
    const resolved = await Promise.all(
      cleanIds.map((id) => getProductById(id, { includeHidden: true }).catch(() => null))
    );
    products = resolved.filter((p): p is Product => Boolean(p));
  }

  catalogCache.set(cacheKey, products, 1000 * 60 * 10);
  return applyVisibility(products);
}

export async function updateAdminProduct(
  productId: number,
  input: AdminProductPatch
): Promise<{ product: Product; syncedToWooRest: boolean }> {
  assertWooConfiguredInProd();
  const cleanId = Number(productId);
  if (!Number.isInteger(cleanId) || cleanId <= 0) {
    throw new UpstreamApiError('Invalid product identifier.', 400, 'VALIDATION_ERROR');
  }

  const existing = await getProductById(cleanId, { includeHidden: true });
  if (!existing) {
    throw new UpstreamApiError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }

  const patch: Partial<Product> = {};
  if (typeof input.name === 'string' && sanitizePlainText(input.name, 200)) {
    patch.name = sanitizePlainText(input.name, 200);
  }
  if (typeof input.short_description === 'string') {
    patch.short_description = sanitizePlainText(input.short_description, 500);
  }
  if (
    input.stock_status === 'instock' ||
    input.stock_status === 'outofstock' ||
    input.stock_status === 'onbackorder'
  ) {
    patch.stock_status = input.stock_status;
  }
  if (input.stock_quantity === null || typeof input.stock_quantity === 'number') {
    patch.stock_quantity =
      input.stock_quantity === null
        ? null
        : Math.max(0, Math.min(100_000, Math.round(input.stock_quantity)));
    patch.manage_stock = input.stock_quantity !== null;
  }
  if (typeof input.featured === 'boolean') {
    patch.featured = input.featured;
  }

  const regularNum =
    input.regular_price !== undefined ? Number(input.regular_price) : Number(existing.regular_price || existing.price || 0);
  const saleRaw = input.sale_price !== undefined ? String(input.sale_price).trim() : existing.sale_price;
  const priceNum =
    input.price !== undefined
      ? Number(input.price)
      : saleRaw && Number(saleRaw) > 0
        ? Number(saleRaw)
        : regularNum;

  if (Number.isFinite(regularNum) && regularNum >= 0 && input.regular_price !== undefined) {
    patch.regular_price = String(regularNum);
  }
  if (input.sale_price !== undefined) {
    const saleNum = Number(saleRaw);
    if (saleRaw && Number.isFinite(saleNum) && saleNum > 0) {
      patch.sale_price = String(saleNum);
      patch.on_sale = saleNum < (Number(patch.regular_price || existing.regular_price) || saleNum + 1);
      patch.price = String(saleNum);
    } else {
      patch.sale_price = '';
      patch.on_sale = false;
      patch.price = String(patch.regular_price || existing.regular_price || priceNum);
    }
  } else if (Number.isFinite(priceNum) && priceNum >= 0 && input.price !== undefined) {
    patch.price = String(priceNum);
    if (!patch.regular_price && !existing.regular_price) {
      patch.regular_price = String(priceNum);
    }
  }

  if (isWooRestConfigured()) {
    const restBody: Record<string, unknown> = {};
    if (patch.name) restBody.name = patch.name;
    if (patch.short_description !== undefined) restBody.short_description = patch.short_description;
    if (patch.regular_price !== undefined) restBody.regular_price = patch.regular_price;
    if (patch.sale_price !== undefined) restBody.sale_price = patch.sale_price;
    if (patch.stock_status !== undefined) restBody.stock_status = patch.stock_status;
    if (patch.stock_quantity !== undefined) {
      restBody.manage_stock = patch.stock_quantity !== null;
      if (patch.stock_quantity !== null) restBody.stock_quantity = patch.stock_quantity;
    }
    if (patch.featured !== undefined) restBody.featured = patch.featured;

    const { data } = await wooRestRequest<WooRawProduct>(`products/${cleanId}`, {
      method: 'PUT',
      body: restBody,
    });
    const updated = mapWooProduct(data);
    adminProductOverrides.delete(cleanId);
    catalogCache.invalidatePrefix('products:');
    return { product: updated, syncedToWooRest: true };
  }

  adminProductOverrides.set(cleanId, {
    ...(adminProductOverrides.get(cleanId) || {}),
    ...patch,
  });

  if (!isWooStoreConfigured()) {
    const idx = DEV_PRODUCTS.findIndex((p) => p.id === cleanId);
    if (idx >= 0) {
      DEV_PRODUCTS[idx] = { ...DEV_PRODUCTS[idx], ...patch };
    }
  }

  catalogCache.invalidatePrefix('products:');
  const merged = applyProductOverride({ ...existing, ...patch });
  return { product: merged, syncedToWooRest: false };
}
