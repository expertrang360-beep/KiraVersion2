import { catalogCache } from '../cache';
import { getServerConfig } from '../config';
import { listCategories } from './categoryService';
import { listProducts } from './productService';

const SITEMAP_CACHE_KEY = 'seo:sitemap:xml';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function resolveSeoBaseUrl(): string {
  const cfg = getServerConfig();
  return (cfg.siteUrl || 'https://kirasecretskincare1.com').replace(/\/+$/, '');
}

export function buildRobotsTxt(baseUrl = resolveSeoBaseUrl()): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /shipping-configuration',
    'Disallow: /payment-configuration',
    'Disallow: /integration-setup',
    'Disallow: /analytics-configuration',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /my-account',
    'Disallow: /wishlist',
    'Disallow: /login',
    'Disallow: /register',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join('\n');
}

export function buildOpenSearchXml(baseUrl = resolveSeoBaseUrl()): string {
  const clean = escapeXml(baseUrl);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">',
    '  <ShortName>Kira Secret Skincare</ShortName>',
    '  <Description>Search original glow lotions, whitening sets, serums, soaps, and organic powders from Kira Secret Skincare.</Description>',
    '  <InputEncoding>UTF-8</InputEncoding>',
    `  <Image width="192" height="192" type="image/png">${clean}/pwa-192x192.png</Image>`,
    `  <Url type="text/html" method="get" template="${clean}/search?q={searchTerms}" />`,
    `  <Url type="application/x-suggestions+json" method="get" template="${clean}/api/search/opensearch?q={searchTerms}" />`,
    '</OpenSearchDescription>',
  ].join('\n');
}

interface SitemapEntry {
  path: string;
  changefreq: string;
  priority: string;
  lastmod?: string;
}

export async function buildSitemapXml(
  baseUrl = resolveSeoBaseUrl()
): Promise<{ xml: string; urlCount: number }> {
  const cached = catalogCache.get<{ xml: string; urlCount: number }>(`${SITEMAP_CACHE_KEY}:${baseUrl}`);
  if (cached) return cached;

  const staticRoutes: SitemapEntry[] = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/shop', changefreq: 'daily', priority: '0.9' },
    { path: '/about', changefreq: 'monthly', priority: '0.6' },
    { path: '/contact', changefreq: 'monthly', priority: '0.6' },
    { path: '/faq', changefreq: 'monthly', priority: '0.6' },
    { path: '/track-order', changefreq: 'weekly', priority: '0.5' },
    { path: '/shipping-delivery', changefreq: 'monthly', priority: '0.5' },
    { path: '/returns-refunds', changefreq: 'monthly', priority: '0.5' },
    { path: '/privacy-policy', changefreq: 'yearly', priority: '0.3' },
    { path: '/terms-and-conditions', changefreq: 'yearly', priority: '0.3' },
  ];

  const dynamicEntries: SitemapEntry[] = [];
  const seenPaths = new Set<string>(staticRoutes.map((r) => r.path));

  try {
    const [categories, firstPage] = await Promise.all([
      listCategories().catch(() => []),
      listProducts({ page: 1, perPage: 48 }).catch(() => null),
    ]);

    for (const cat of categories) {
      const catPath = `/product-category/${encodeURIComponent(cat.slug)}`;
      if (!seenPaths.has(catPath)) {
        seenPaths.add(catPath);
        dynamicEntries.push({ path: catPath, changefreq: 'weekly', priority: '0.8' });
      }
    }

    const addProducts = (products: NonNullable<typeof firstPage>['products']) => {
      for (const product of products) {
        const prodPath = `/product/${encodeURIComponent(product.slug)}`;
        if (!seenPaths.has(prodPath)) {
          seenPaths.add(prodPath);
          const lastmod =
            product.date_created && !Number.isNaN(Date.parse(product.date_created))
              ? new Date(product.date_created).toISOString().slice(0, 10)
              : undefined;
          dynamicEntries.push({
            path: prodPath,
            changefreq: 'daily',
            priority: product.featured ? '0.9' : '0.7',
            lastmod,
          });
        }
      }
    };

    if (firstPage) {
      addProducts(firstPage.products);
      const maxPages = Math.min(5, Math.max(1, firstPage.totalPages || 1));
      if (maxPages > 1) {
        const pagePromises: Array<ReturnType<typeof listProducts>> = [];
        for (let page = 2; page <= maxPages; page++) {
          pagePromises.push(listProducts({ page, perPage: 48 }));
        }
        const extraPages = await Promise.allSettled(pagePromises);
        for (const res of extraPages) {
          if (res.status === 'fulfilled') {
            addProducts(res.value.products);
          }
        }
      }
    }
  } catch {
    // Gracefully return static routes if catalog fetch temporarily fails
  }

  const allEntries = [...staticRoutes, ...dynamicEntries];
  const urlNodes = allEntries
    .map((entry) => {
      const loc = escapeXml(`${baseUrl}${entry.path}`);
      const lastmodTag = entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : '';
      return `<url><loc>${loc}</loc>${lastmodTag}<changefreq>${entry.changefreq}</changefreq><priority>${entry.priority}</priority></url>`;
    })
    .join('');

  const result = {
    xml: `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urlNodes}</urlset>`,
    urlCount: allEntries.length,
  };

  catalogCache.set(`${SITEMAP_CACHE_KEY}:${baseUrl}`, result, 1000 * 60 * 60);
  return result;
}
