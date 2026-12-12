import express from 'express';
import { createApiRouter } from '../server/routes/apiRouter';
import { buildOpenSearchXml, buildRobotsTxt, buildSitemapXml } from '../server/services/seoService';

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
  res.type('text/plain').send(buildRobotsTxt());
});

app.get('/opensearch.xml', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.type('application/opensearchdescription+xml').send(buildOpenSearchXml());
});

app.get('/sitemap.xml', async (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  const { xml } = await buildSitemapXml();
  res.type('application/xml').send(xml);
});

export default app;
