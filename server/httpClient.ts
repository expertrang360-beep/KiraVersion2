import http from 'http';
import https from 'https';
import { getServerConfig } from './config';

export class UpstreamApiError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 502, code = 'UPSTREAM_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function assertSafeExternalUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new UpstreamApiError('Invalid upstream protocol.', 400, 'INVALID_URL');
  }
  const host = parsed.hostname.toLowerCase();
  const blockedHosts = ['169.254.169.254', '0.0.0.0'];
  if (blockedHosts.includes(host)) {
    throw new UpstreamApiError('Blocked upstream host.', 400, 'BLOCKED_HOST');
  }
  return parsed;
}

export interface SimpleHttpResponse {
  ok: boolean;
  status: number;
  headers: Headers;
  text: () => Promise<string>;
  json: <T = unknown>() => Promise<T>;
  buffer: () => Promise<Buffer>;
}

function getProxyUrl(): URL | null {
  const raw = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function requestViaHttpsProxy(
  target: URL,
  proxyUrl: URL,
  init: RequestInit,
  timeoutMs: number
): Promise<SimpleHttpResponse> {
  return new Promise((resolve, reject) => {
    const port = target.port || (target.protocol === 'https:' ? '443' : '80');
    const connectReq = http.request({
      host: proxyUrl.hostname,
      port: Number(proxyUrl.port || (proxyUrl.protocol === 'https:' ? 443 : 80)),
      method: 'CONNECT',
      path: `${target.hostname}:${port}`,
    });

    const timer = setTimeout(() => {
      connectReq.destroy();
      reject(new UpstreamApiError('The storefront backend timed out. Please try again.', 504, 'TIMEOUT'));
    }, timeoutMs);

    connectReq.on('error', () => {
      clearTimeout(timer);
      reject(new UpstreamApiError('Unable to reach the storefront proxy.', 502, 'NETWORK_ERROR'));
    });

    connectReq.on('connect', (connectRes, socket) => {
      if (connectRes.statusCode !== 200) {
        clearTimeout(timer);
        socket.destroy();
        reject(new UpstreamApiError('Proxy connection rejected.', 502, 'PROXY_ERROR'));
        return;
      }

      const rawHeaders = new Headers(init.headers);
      if (!rawHeaders.has('User-Agent')) {
        rawHeaders.set('User-Agent', 'WooCommerce-Storefront/1.0');
      }
      if (!rawHeaders.has('Accept')) {
        rawHeaders.set('Accept', 'application/json');
      }
      const headerObj: Record<string, string> = {
        Host: target.host,
      };
      rawHeaders.forEach((v, k) => {
        headerObj[k] = v;
      });

      const bodyStr = typeof init.body === 'string' ? init.body : undefined;
      if (bodyStr !== undefined) {
        headerObj['Content-Length'] = String(Buffer.byteLength(bodyStr));
      }

      const onUpstreamResponse = (upstreamRes: http.IncomingMessage) => {
        const chunks: Buffer[] = [];
        upstreamRes.on('data', (chunk: Buffer) => chunks.push(chunk));
        upstreamRes.on('end', () => {
          clearTimeout(timer);
          const rawBuf = Buffer.concat(chunks);
          const rawText = rawBuf.toString('utf8');
          const outHeaders = new Headers();
          for (const [k, v] of Object.entries(upstreamRes.headers)) {
            if (Array.isArray(v)) {
              outHeaders.set(k, v.join(', '));
            } else if (typeof v === 'string') {
              outHeaders.set(k, v);
            }
          }
          const status = upstreamRes.statusCode || 500;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: outHeaders,
            text: async () => rawText,
            json: async <T>() => JSON.parse(rawText) as T,
            buffer: async () => rawBuf,
          });
        });
      };

      const upstreamReq =
        target.protocol === 'https:'
          ? https.request(
              {
                hostname: target.hostname,
                port: Number(port),
                path: target.pathname + target.search,
                method: init.method || 'GET',
                agent: false,
                createConnection: () => socket,
                servername: target.hostname,
                headers: headerObj,
              },
              onUpstreamResponse
            )
          : http.request(
              {
                hostname: target.hostname,
                port: Number(port),
                path: target.pathname + target.search,
                method: init.method || 'GET',
                agent: false,
                createConnection: () => socket,
                headers: headerObj,
              },
              onUpstreamResponse
            );

      upstreamReq.on('error', () => {
        clearTimeout(timer);
        reject(new UpstreamApiError('Unable to reach the storefront backend.', 502, 'NETWORK_ERROR'));
      });

      if (bodyStr !== undefined) {
        upstreamReq.write(bodyStr);
      }
      upstreamReq.end();
    });

    connectReq.end();
  });
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 45000
): Promise<SimpleHttpResponse> {
  const target = assertSafeExternalUrl(url);
  const headers = new Headers(init.headers);
  if (!headers.has('User-Agent')) {
    headers.set('User-Agent', 'WooCommerce-Storefront/1.0');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const proxyUrl = getProxyUrl();
  if (proxyUrl) {
    return requestViaHttpsProxy(target, proxyUrl, { ...init, headers }, timeoutMs);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      ...init,
      headers,
      redirect: init.redirect || 'follow',
      signal: controller.signal,
    });
    return {
      ok: resp.ok,
      status: resp.status,
      headers: resp.headers,
      text: () => resp.text(),
      json: <T>() => resp.json() as Promise<T>,
      buffer: async () => Buffer.from(await resp.arrayBuffer()),
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new UpstreamApiError('The storefront backend timed out. Please try again.', 504, 'TIMEOUT');
    }
    throw new UpstreamApiError('Unable to reach the storefront backend.', 502, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

let preferWooQueryAuth = false;

export async function wooRestRequest<T>(
  endpoint: string,
  options: {
    method?: string;
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  } = {}
): Promise<{ data: T; headers: Headers }> {
  const cfg = getServerConfig();
  if (!cfg.woo.storeUrl || !cfg.woo.consumerKey || !cfg.woo.consumerSecret) {
    throw new UpstreamApiError(
      'WooCommerce REST API credentials are not configured.',
      503,
      'WOOCOMMERCE_NOT_CONFIGURED'
    );
  }

  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const buildUrl = (includeAuthParams: boolean) => {
    const url = new URL(`${cfg.woo.storeUrl}/wp-json/${cfg.woo.apiVersion}/${cleanEndpoint}`);
    if (options.query) {
      for (const [k, v] of Object.entries(options.query)) {
        if (v !== undefined && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }
    if (includeAuthParams) {
      url.searchParams.set('consumer_key', cfg.woo.consumerKey);
      url.searchParams.set('consumer_secret', cfg.woo.consumerSecret);
    }
    return url.toString();
  };

  const useQueryFirst = preferWooQueryAuth && cfg.woo.storeUrl.startsWith('https://');
  const auth = Buffer.from(`${cfg.woo.consumerKey}:${cfg.woo.consumerSecret}`).toString('base64');
  let response = await fetchWithTimeout(buildUrl(useQueryFirst), {
    method: options.method || 'GET',
    headers: {
      ...(useQueryFirst ? {} : { Authorization: `Basic ${auth}` }),
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'WooCommerce-Storefront/1.0',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  // Fallback for LiteSpeed/FastCGI hosts that strip Authorization headers on HTTPS
  if (!useQueryFirst && response.status === 401 && cfg.woo.storeUrl.startsWith('https://')) {
    response = await fetchWithTimeout(buildUrl(true), {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'WooCommerce-Storefront/1.0',
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (response.ok) {
      preferWooQueryAuth = true;
    }
  }

  if (!response.ok) {
    let message = 'WooCommerce API request failed.';
    try {
      const errJson = (await response.json()) as { message?: string; code?: string };
      if (errJson?.message) {
        message = errJson.message
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#039;|&rsquo;|&#8217;/g, "'")
          .trim();
      }
    } catch {
      // ignore json parse failure
    }
    throw new UpstreamApiError(message, response.status, 'WOOCOMMERCE_API_ERROR');
  }

  const data = (await response.json()) as T;
  return { data, headers: response.headers };
}

const storeApiNonceCache = new Map<string, { nonce: string; expiresAt: number }>();

export function getCachedStoreApiNonce(cartToken: string | undefined): string | undefined {
  if (!cartToken) return undefined;
  const entry = storeApiNonceCache.get(cartToken);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    storeApiNonceCache.delete(cartToken);
    return undefined;
  }
  return entry.nonce;
}

export function invalidateCachedStoreApiNonce(cartToken: string | undefined): void {
  if (cartToken) storeApiNonceCache.delete(cartToken);
}

export async function wooStoreApiRequest<T>(
  endpoint: string,
  options: {
    method?: string;
    cartToken?: string;
    nonce?: string;
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<{ data: T; headers: Headers; cartToken: string | null; nonce: string | null }> {
  const cfg = getServerConfig();
  if (!cfg.woo.storeUrl) {
    throw new UpstreamApiError('WooCommerce Store URL is not configured.', 503, 'WOOCOMMERCE_NOT_CONFIGURED');
  }

  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const url = new URL(`${cfg.woo.storeUrl}/wp-json/wc/store/v1/${cleanEndpoint}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': 'WooCommerce-Storefront/1.0',
  };
  if (options.cartToken) {
    headers['Cart-Token'] = options.cartToken;
  }
  if (options.nonce) {
    headers['Nonce'] = options.nonce;
  }

  const response = await fetchWithTimeout(
    url.toString(),
    {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    },
    options.timeoutMs
  );

  const nextCartToken = response.headers.get('Cart-Token') || options.cartToken || null;
  const nextNonce = response.headers.get('Nonce') || options.nonce || null;

  if (nextCartToken && nextNonce) {
    storeApiNonceCache.set(nextCartToken, {
      nonce: nextNonce,
      expiresAt: Date.now() + 1000 * 60 * 10,
    });
  }

  if (!response.ok) {
    if (response.status === 403 && options.cartToken) {
      storeApiNonceCache.delete(options.cartToken);
    }
    let message = 'Store API request failed.';
    try {
      const errJson = (await response.json()) as { message?: string };
      if (errJson?.message) {
        message = errJson.message
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#039;|&rsquo;|&#8217;/g, "'")
          .trim();
      }
    } catch {
      // ignore
    }
    throw new UpstreamApiError(message, response.status, 'STORE_API_ERROR');
  }

  const data = (await response.json()) as T;
  return { data, headers: response.headers, cartToken: nextCartToken, nonce: nextNonce };
}
