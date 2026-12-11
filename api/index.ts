import express from 'express';
import { getServerConfig } from '../server/config';
import { createApiRouter } from '../server/routes/apiRouter';
import { listCategories } from '../server/services/categoryService';
import { listProducts } from '../server/services/productService';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// The Vercel rewrite targets this single function and forwards the original
// path as `__vercel_path`. Restore it before Express evaluates route matches.
app.use((req, _res, next) => {
  const parsed = new URL(req.url, 'http://localhost');
  const forwardedPath = parsed.searchParams.get('__vercel_path');
  if (forwardedPath && forwardedPath.startsWith('/')) {
    parsed.searchParams.delete('__vercel_path');
    req.url = `${forwardedPath}${parsed.search}`;
  }
  next();
});

// Vercel can invoke this function with either the original `/api/*` path or
// the path after stripping the function prefix. Mount the same router at both
// levels so rewrites work consistently across Vercel and local development.
const apiRouter = createApiRouter();
app.use('/api', apiRouter);
app.use('/', apiRouter);

app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!err) return next();
  const status =
    (err as { status?: number; statusCode?: number })?.status ||
    (err as { statusCode?: number })?.statusCode ||
    500;
  if (req.path.startsWith('/api')) {
    if (status === 400 || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request payload.', code: 'BAD_REQUEST' });
      return;
    }
    res.status(status).json({ error: 'An unexpected storefront error occurred.', code: 'SERVER_ERROR' });
    return;
  }
  res.status(status).send('An unexpected error occurred.');
});

app.get('/robots.txt', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const cfg = getServerConfig();
  const baseUrl = cfg.siteUrl || 'https://kirasecretskincare1.com';
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /cart',
      'Disallow: /checkout',
      'Disallow: /my-account',
      'Disallow: /wishlist',
      'Disallow: /login',
      'Disallow: /register',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ].join('\n')
  );
});

app.get('/sitemap.xml', async (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  const cfg = getServerConfig();
  const baseUrl = cfg.siteUrl || 'https://kirasecretskincare1.com';
  const staticRoutes = [
    '/',
    '/shop',
    '/about',
    '/contact',
    '/faq',
    '/track-order',
    '/shipping-delivery',
    '/returns-refunds',
    '/privacy-policy',
    '/terms-and-conditions',
  ];
  let dynamicRoutes: string[] = [];
  try {
    const [cats, prods] = await Promise.all([
      listCategories(),
      listProducts({ perPage: 48 }),
    ]);
    dynamicRoutes = [
      ...cats.map((c) => `/product-category/${c.slug}`),
      ...prods.products.map((p) => `/product/${p.slug}`),
    ];
  } catch {
    // fallback to static routes
  }
  const urls = [...staticRoutes, ...dynamicRoutes]
    .map(
      (route) =>
        `<url><loc>${baseUrl}${route}</loc><changefreq>${route.startsWith('/product/') ? 'daily' : 'weekly'}</changefreq></url>`
    )
    .join('');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`
  );
});

export default app;
