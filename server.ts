import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import http from 'http';
import { getServerConfig } from './server/config';
import { createApiRouter } from './server/routes/apiRouter';
import { buildOpenSearchXml, buildRobotsTxt, buildSitemapXml } from './server/services/seoService';
import { startReviewOutreachScheduler } from './server/services/reviewOutreachService';

async function startServer() {
  const cfg = getServerConfig();
  const app = express();
  const httpServer = http.createServer(app);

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
    res.type('text/plain').send(buildRobotsTxt());
  });

  // SEO: OpenSearch descriptor for browser & search engine site search integration
  app.get('/opensearch.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.type('application/opensearchdescription+xml').send(buildOpenSearchXml());
  });

  // SEO: Dynamic XML Sitemap sourced from WooCommerce catalog
  app.get('/sitemap.xml', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    const { xml } = await buildSitemapXml();
    res.type('application/xml').send(xml);
  });

  if (!cfg.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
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

  httpServer.listen(cfg.port, '0.0.0.0', () => {
    console.log(`Kira Secret Skincare storefront listening on port ${cfg.port}`);
    startReviewOutreachScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start storefront server:', err);
  process.exit(1);
});
