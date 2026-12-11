import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getServerConfig } from './config';

export interface SessionPayload {
  customerId: number;
  email: string;
  firstName: string;
  lastName: string;
  role: 'customer';
  exp: number;
  isDevFixture?: boolean;
}

export const SESSION_COOKIE_NAME = 'kira_session';
export const CART_COOKIE_NAME = 'kira_cart_token';

// --- Input Sanitization & Safe HTML ---

export function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeEmail(input: unknown): string {
  const clean = sanitizePlainText(input, 254).toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(clean) ? clean : '';
}

export function sanitizeHtmlContent(rawHtml: unknown): string {
  if (typeof rawHtml !== 'string') return '';
  // Remove dangerous tags, event handlers, inline styles, and scriptable URL schemes
  return rawHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|svg|math|base|meta|link)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|svg|math|base|meta|link)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(srcdoc|formaction|style)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*["']?\s*(javascript:|data:|vbscript:)[^"'\s>]*/gi, '$1="#"')
    .trim();
}

export function stripHtmlToText(rawHtml: unknown): string {
  if (typeof rawHtml !== 'string') return '';
  return rawHtml
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// --- Session Signing & Cookie Parsing ---

function base64UrlEncode(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const cfg = getServerConfig();
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', cfg.sessionSecret).update(encoded).digest()
  );
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const cfg = getServerConfig();

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', cfg.sessionSecret).update(encoded).digest()
  );

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded).toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.customerId !== 'number' || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signOrderAccessToken(orderId: number, billingEmail: string, ttlSeconds = 60 * 60 * 24): string {
  const cfg = getServerConfig();
  const payload = {
    orderId,
    email: sanitizeEmail(billingEmail),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', cfg.sessionSecret).update(`order:${encoded}`).digest()
  );
  return `${encoded}.${signature}`;
}

export function verifyOrderAccessToken(
  token: string | undefined,
  expectedOrderId: number
): { orderId: number; email: string } | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const cfg = getServerConfig();

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', cfg.sessionSecret).update(`order:${encoded}`).digest()
  );
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded).toString('utf8')) as {
      orderId?: number;
      email?: string;
      exp?: number;
    };
    if (!parsed || parsed.orderId !== expectedOrderId || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { orderId: parsed.orderId, email: String(parsed.email || '') };
  } catch {
    return null;
  }
}

export function timingSafeStringMatch(aStr: string | undefined, bStr: string | undefined): boolean {
  if (!aStr || !bStr) return false;
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function extractSessionFromRequest(req: Request): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const verified = verifySessionToken(bearerToken);
    if (verified) return verified;
  }
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure;
}

export function setHttpOnlyCookie(
  res: Response,
  req: Request,
  name: string,
  value: string,
  maxAgeSeconds = 60 * 60 * 24 * 7
): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  const existing = res.getHeader('Set-Cookie');
  const nextCookie = parts.join('; ');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, nextCookie]);
  } else if (typeof existing === 'string') {
    res.setHeader('Set-Cookie', [existing, nextCookie]);
  } else {
    res.setHeader('Set-Cookie', nextCookie);
  }
}

export function clearHttpOnlyCookie(res: Response, req: Request, name: string): void {
  setHttpOnlyCookie(res, req, name, '', 0);
}

// --- CSRF & Origin Validation ---

export function requireCsrfProtection(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  // Webhook routes authenticate via cryptographic HMAC signatures, not browser CSRF
  if (req.path.startsWith('/webhooks/')) {
    return next();
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  const requestedWith = req.headers['x-requested-with'];

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const requestHost = host.split(',')[0].trim().toLowerCase();
      if (requestHost && originHost !== requestHost) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  } else if (requestedWith !== 'XMLHttpRequest' && !req.headers.authorization) {
    res.status(403).json({ error: 'Missing request verification header.' });
    return;
  }

  next();
}

// --- Auth Middleware ---

export function requireAuthenticatedCustomer(req: Request, res: Response, next: NextFunction): void {
  const session = extractSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Please sign in to access your account.' });
    return;
  }
  (req as Request & { customerSession?: SessionPayload }).customerSession = session;
  next();
}

// --- Rate Limiting ---

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: { windowMs: number; max: number; message?: string }) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      ((req.headers['x-forwarded-for'] as string) || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();

    if (buckets.size > 5000) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) buckets.delete(k);
      }
    }

    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (bucket.count >= options.max) {
      res.status(429).json({
        error: options.message || 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }

    bucket.count += 1;
    next();
  };
}

// --- Webhook HMAC & Idempotency ---

export function verifyHmacSignature(
  rawBody: Buffer | string,
  signature: string | undefined,
  secret: string,
  encoding: 'base64' | 'hex' = 'base64'
): boolean {
  if (!signature || !secret) return false;
  const computed = crypto.createHmac('sha256', secret).update(rawBody).digest(encoding);
  const sigBuf = Buffer.from(signature.trim());
  const compBuf = Buffer.from(computed);
  if (sigBuf.length !== compBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, compBuf);
}

const idempotencyStore = new Map<string, { expiresAt: number; result?: unknown }>();

export function hasProcessedIdempotencyKey(key: string): boolean {
  const entry = idempotencyStore.get(key);
  if (!entry) return false;
  if (entry.expiresAt < Date.now()) {
    idempotencyStore.delete(key);
    return false;
  }
  return true;
}

export function markIdempotencyKey(key: string, result?: unknown, ttlMs = 1000 * 60 * 60 * 24): void {
  idempotencyStore.set(key, { expiresAt: Date.now() + ttlMs, result });
}

export function getIdempotentResult<T = unknown>(key: string): T | undefined {
  const entry = idempotencyStore.get(key);
  if (!entry || entry.expiresAt < Date.now()) return undefined;
  return entry.result as T | undefined;
}
