import { catalogCache } from '../cache';
import { assertWooConfiguredInProd, isDevFixtureMode, resolveWooMediaUrl } from '../config';
import { DEV_PRODUCTS } from '../devFixtures';
import { wooRestRequest } from '../httpClient';
import { sanitizePlainText } from '../security';
import type { ProductVariation } from '../../src/types/commerce';

interface WooRawVariation {
  id: number;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  weight?: string;
  dimensions?: { length?: string; width?: string; height?: string };
  shipping_class?: string;
  shipping_class_id?: number;
  virtual?: boolean;
  attributes: Array<{ id?: number; name: string; option: string }>;
  image?: { id: number; src: string; alt: string } | null;
}

function mapVariation(raw: WooRawVariation): ProductVariation {
  const cleanWeight = sanitizePlainText(raw.weight || '', 30);
  const length = sanitizePlainText(raw.dimensions?.length || '', 20);
  const width = sanitizePlainText(raw.dimensions?.width || '', 20);
  const height = sanitizePlainText(raw.dimensions?.height || '', 20);
  const hasDimensions = Boolean(length || width || height);

  return {
    id: raw.id,
    sku: sanitizePlainText(raw.sku, 80),
    price: String(raw.price || '0'),
    regular_price: String(raw.regular_price || raw.price || '0'),
    sale_price: String(raw.sale_price || ''),
    on_sale: Boolean(raw.on_sale),
    stock_status: raw.stock_status || 'instock',
    stock_quantity: raw.stock_quantity ?? null,
    ...(cleanWeight ? { weight: cleanWeight } : {}),
    ...(hasDimensions ? { dimensions: { length, width, height } } : {}),
    ...(raw.shipping_class ? { shipping_class: sanitizePlainText(raw.shipping_class, 80) } : {}),
    ...(typeof raw.shipping_class_id === 'number'
      ? { shipping_class_id: raw.shipping_class_id }
      : {}),
    ...(typeof raw.virtual === 'boolean' ? { virtual: raw.virtual } : {}),
    attributes: (raw.attributes || []).map((a) => ({
      id: a.id,
      name: sanitizePlainText(a.name, 80),
      option: sanitizePlainText(a.option, 80),
    })),
    image: raw.image
      ? {
          id: raw.image.id,
          src: resolveWooMediaUrl(raw.image.src),
          alt: sanitizePlainText(raw.image.alt || '', 180),
        }
      : null,
  };
}

export async function getProductVariations(productId: number): Promise<ProductVariation[]> {
  assertWooConfiguredInProd();
  if (isDevFixtureMode()) {
    const product = DEV_PRODUCTS.find((p) => p.id === productId);
    return product?.variations || [];
  }

  const cacheKey = `variations:${productId}`;
  const cached = catalogCache.get<ProductVariation[]>(cacheKey);
  if (cached) return cached;

  const { data } = await wooRestRequest<WooRawVariation[]>(`products/${productId}/variations`, {
    query: { per_page: 100 },
  });

  const mapped = data.map(mapVariation);
  catalogCache.set(cacheKey, mapped, 1000 * 60 * 3);
  return mapped;
}

export async function getVariationById(
  productId: number,
  variationId: number
): Promise<ProductVariation | null> {
  const list = await getProductVariations(productId);
  return list.find((v) => v.id === variationId) || null;
}
