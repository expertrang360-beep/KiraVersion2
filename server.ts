import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { getServerConfig } from './server/config';
import { createApiRouter } from './server/routes/apiRouter';
import { listCategories } from './server/services/categoryService';
import { listProducts } from './server/services/productService';

async function startServer() {
  const cfg = getServerConfig();
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Preserve rawBody for HMAC signature verification on webhooks
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Mount API routes
  app.use('/api', createApiRouter());

  // Structured JSON error handler for malformed JSON bodies or upstream Express errors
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

  // SEO: Dynamic robots.txt
  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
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

  // SEO: Dynamic XML Sitemap sourced from WooCommerce catalog
  app.get('/sitemap.xml', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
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
      // Fallback to static routes if upstream is temporarily unavailable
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

  if (!cfg.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1d',
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Storefront build not found.');
      }
    });
  }

  app.listen(cfg.port, '0.0.0.0', () => {
    console.log(`Kira Secret Skincare storefront listening on port ${cfg.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start storefront server:', err);
  process.exit(1);
});
