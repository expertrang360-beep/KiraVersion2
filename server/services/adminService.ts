import { catalogCache } from '../cache';
import { getServerConfig, isNombaConfigured, isWooRestConfigured, isWooStoreConfigured } from '../config';
import type { OrderRecord, Product, ProductReview } from '../../src/types/commerce';
import { listCategories } from './categoryService';
import { convertCurrencyToNgn } from './currencyService';
import { listAdminOrders } from './orderService';
import { getAdminPaymentConfiguration } from './paymentService';
import { listProducts } from './productService';
import { listAdminReviews } from './reviewService';
import { getShippingConfiguration } from './shippingService';

export interface AdminOverviewSnapshot {
  generatedAt: string;
  environment: {
    nodeEnv: string;
    mode: 'live' | 'development-fixture';
    wooStoreConfigured: boolean;
    wooRestConfigured: boolean;
    nombaConfigured: boolean;
    siteUrl: string;
    webhookUrls: {
      woocommerce: string;
      nomba: string;
    };
  };
  metrics: {
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    grossOrderVolumeNgn: number;
    totalProducts: number;
    inStockProducts: number;
    outOfStockProducts: number;
    onSaleProducts: number;
    totalCategories: number;
    shippingZonesCount: number;
    enabledPaymentMethodsCount: number;
    reviewsCount: number;
  };
  cache: {
    size: number;
    maxEntries: number;
  };
  recentOrders: OrderRecord[];
  ordersSource: 'woocommerce-rest-api' | 'storefront-ledger';
}

export async function getAdminOverviewSnapshot(): Promise<AdminOverviewSnapshot> {
  const cfg = getServerConfig();

  const [ordersRes, productsRes, categories, reviews] = await Promise.all([
    listAdminOrders().catch(() => ({
      orders: [] as OrderRecord[],
      source: 'storefront-ledger' as const,
    })),
    listProducts({ perPage: 48 }).catch(() => ({
      products: [] as Product[],
      total: 0,
      totalPages: 1,
      page: 1,
      perPage: 48,
      isDevFixture: false,
    })),
    listCategories().catch(() => []),
    listAdminReviews('all').catch(() => [] as ProductReview[]),
  ]);

  const shippingCfg = getShippingConfiguration();
  const paymentCfg = getAdminPaymentConfiguration();

  const orders = ordersRes.orders;
  const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'on-hold').length;
  const completedOrders = orders.filter(
    (o) => o.status === 'processing' || o.status === 'completed'
  ).length;
  const orderTotalsNgn = await Promise.all(
    orders
      .filter((o) => o.status !== 'cancelled' && o.status !== 'refunded')
      .map((o) => convertCurrencyToNgn(Number(o.total) || 0, o.currency))
  );
  const grossOrderVolumeNgn = orderTotalsNgn.reduce((sum, val) => sum + val, 0);

  const products = productsRes.products;
  const inStockProducts = products.filter((p) => p.stock_status === 'instock').length;
  const outOfStockProducts = products.filter((p) => p.stock_status === 'outofstock').length;
  const onSaleProducts = products.filter((p) => p.on_sale).length;

  const baseSite = cfg.siteUrl || 'https://kirasecretskincare1.com';

  return {
    generatedAt: new Date().toISOString(),
    environment: {
      nodeEnv: cfg.nodeEnv,
      mode: isWooStoreConfigured(cfg) ? 'live' : 'development-fixture',
      wooStoreConfigured: isWooStoreConfigured(cfg),
      wooRestConfigured: isWooRestConfigured(cfg),
      nombaConfigured: isNombaConfigured(cfg),
      siteUrl: baseSite,
      webhookUrls: {
        woocommerce: `${baseSite}/api/webhooks/woocommerce`,
        nomba: `${baseSite}/api/webhooks/nomba`,
      },
    },
    metrics: {
      totalOrders: orders.length,
      pendingOrders,
      completedOrders,
      grossOrderVolumeNgn,
      totalProducts: productsRes.total || products.length,
      inStockProducts,
      outOfStockProducts,
      onSaleProducts,
      totalCategories: categories.length,
      shippingZonesCount: shippingCfg.zones.length,
      enabledPaymentMethodsCount: paymentCfg.configuration.methods.filter((m) => m.enabled).length,
      reviewsCount: reviews.length,
    },
    cache: catalogCache.getStats(),
    recentOrders: orders.slice(0, 6),
    ordersSource: ordersRes.source,
  };
}

export function flushAllAdminCaches(): { clearedEntries: number; flushedAt: string } {
  const clearedEntries = catalogCache.clearAll();
  return {
    clearedEntries,
    flushedAt: new Date().toISOString(),
  };
}
