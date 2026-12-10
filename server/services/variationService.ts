import { catalogCache } from '../cache';
import { assertWooConfiguredInProd, isDevFixtureMode } from '../config';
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
  attributes: Array<{ id?: number; name: string; option: string }>;
  image?: { id: number; src: string; alt: string } | null;
}

function mapVariation(raw: WooRawVariation): ProductVariation {
  return {
    id: raw.id,
    sku: sanitizePlainText(raw.sku, 80),
    price: String(raw.price || '0'),
    regular_price: String(raw.regular_price || raw.price || '0'),
    sale_price: String(raw.sale_price || ''),
    on_sale: Boolean(raw.on_sale),
    stock_status: raw.stock_status || 'instock',
    stock_quantity: raw.stock_quantity ?? null,
    attributes: (raw.attributes || []).map((a) => ({
      id: a.id,
      name: sanitizePlainText(a.name, 80),
      option: sanitizePlainText(a.option, 80),
    })),
    image: raw.image
      ? {
          id: raw.image.id,
          src: raw.image.src,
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
