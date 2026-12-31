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

export function isUpstreamConnectivityError(err: unknown): boolean {
  if (!(err instanceof UpstreamApiError)) return false;
  return err.code === 'PROXY_ERROR' || err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT';
}

const upstreamCircuitBreakers = new Map<string, { openUntil: number; lastCode: string; lastMessage: string }>();
const CIRCUIT_COOLDOWN_MS = 25000;

function checkCircuitBreaker(target: URL): void {
  const state = upstreamCircuitBreakers.get(target.origin);
  if (!state) return;
  if (Date.now() < state.openUntil) {
    throw new UpstreamApiError(
      state.lastMessage || 'The storefront backend is temporarily unreachable.',
      state.lastCode === 'TIMEOUT' ? 504 : 502,
      state.lastCode
    );
  }
  upstreamCircuitBreakers.delete(target.origin);
}

function recordCircuitFailure(target: URL, err: unknown): void {
  if (!isUpstreamConnectivityError(err) || !(err instanceof UpstreamApiError)) return;
  upstreamCircuitBreakers.set(target.origin, {
    openUntil: Date.now() + CIRCUIT_COOLDOWN_MS,
    lastCode: err.code,
    lastMessage: err.message,
  });
}

function recordCircuitSuccess(target: URL): void {
  upstreamCircuitBreakers.delete(target.origin);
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
  setCookies: string[];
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
    let settled = false;
    let activeSocket: import('stream').Duplex | null = null;
    let activeUpstreamReq: http.ClientRequest | null = null;

    const connectReq = http.request({
      host: proxyUrl.hostname,
      port: Number(proxyUrl.port || (proxyUrl.protocol === 'https:' ? 443 : 80)),
      method: 'CONNECT',
      path: `${target.hostname}:${port}`,
      agent: false,
    });

    const finishReject = (err: UpstreamApiError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    };

    const finishResolve = (res: SimpleHttpResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };

    const timer = setTimeout(() => {
      activeUpstreamReq?.destroy();
      activeSocket?.destroy();
      connectReq.destroy();
      finishReject(new UpstreamApiError('The storefront backend timed out. Please try again.', 504, 'TIMEOUT'));
    }, timeoutMs);

    connectReq.on('error', () => {
      activeUpstreamReq?.destroy();
      activeSocket?.destroy();
      finishReject(new UpstreamApiError('Unable to reach the storefront proxy.', 502, 'NETWORK_ERROR'));
    });

    connectReq.on('connect', (connectRes, socket) => {
      if (settled) {
        socket.destroy();
        return;
      }
      activeSocket = socket;
      if (connectRes.statusCode !== 200) {
        socket.destroy();
        finishReject(new UpstreamApiError('Proxy connection rejected.', 502, 'PROXY_ERROR'));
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
          const setCookies: string[] = [];
          for (const [k, v] of Object.entries(upstreamRes.headers)) {
            if (k.toLowerCase() === 'set-cookie') {
              if (Array.isArray(v)) {
                setCookies.push(...v);
                outHeaders.set(k, v.join(', '));
              } else if (typeof v === 'string') {
                setCookies.push(v);
                outHeaders.set(k, v);
              }
            } else if (Array.isArray(v)) {
              outHeaders.set(k, v.join(', '));
            } else if (typeof v === 'string') {
              outHeaders.set(k, v);
            }
          }
          const status = upstreamRes.statusCode || 500;
          finishResolve({
            ok: status >= 200 && status < 300,
            status,
            headers: outHeaders,
            setCookies,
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
      activeUpstreamReq = upstreamReq;

      upstreamReq.on('error', () => {
        activeSocket?.destroy();
        finishReject(new UpstreamApiError('Unable to reach the storefront backend.', 502, 'NETWORK_ERROR'));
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
  timeoutMs = 12000,
  options: { skipCircuitBreaker?: boolean } = {}
): Promise<SimpleHttpResponse> {
  const target = assertSafeExternalUrl(url);
  if (!options.skipCircuitBreaker) {
    checkCircuitBreaker(target);
  }
  const headers = new Headers(init.headers);
  if (!headers.has('User-Agent')) {
    headers.set('User-Agent', 'WooCommerce-Storefront/1.0');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const proxyUrl = getProxyUrl();
  if (proxyUrl) {
    try {
      const redirectMode = init.redirect || 'follow';
      if (redirectMode !== 'follow') {
        const resp = await requestViaHttpsProxy(target, proxyUrl, { ...init, headers }, timeoutMs);
        recordCircuitSuccess(target);
        return resp;
      }

      let currentUrl = target;
      let currentMethod = (init.method || 'GET').toUpperCase();
      let currentBody = init.body;
      const currentHeaders = new Headers(headers);

      for (let hop = 0; hop <= 5; hop++) {
        const resp = await requestViaHttpsProxy(
          currentUrl,
          proxyUrl,
          { ...init, method: currentMethod, headers: currentHeaders, body: currentBody },
          timeoutMs
        );
        recordCircuitSuccess(currentUrl);
        if ([301, 302, 303, 307, 308].includes(resp.status)) {
          const location = resp.headers.get('location');
          if (!location || hop === 5) return resp;
          const nextUrl = assertSafeExternalUrl(new URL(location, currentUrl).toString());
          if (resp.status === 301 || resp.status === 302 || resp.status === 303) {
            currentMethod = 'GET';
            currentBody = undefined;
            currentHeaders.delete('Content-Type');
            currentHeaders.delete('Content-Length');
          }
          if (nextUrl.origin !== currentUrl.origin) {
            currentHeaders.delete('Authorization');
          }
          currentUrl = nextUrl;
          continue;
        }
        return resp;
      }
    } catch (err) {
      if (!options.skipCircuitBreaker) {
        recordCircuitFailure(target, err);
      }
      throw err;
    }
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
    const headerBag = resp.headers as Headers & { getSetCookie?: () => string[] };
    const setCookies =
      typeof headerBag.getSetCookie === 'function'
        ? headerBag.getSetCookie()
        : resp.headers.get('set-cookie')
          ? [resp.headers.get('set-cookie') as string]
          : [];
    recordCircuitSuccess(target);
    return {
      ok: resp.ok,
      status: resp.status,
      headers: resp.headers,
      setCookies,
      text: () => resp.text(),
      json: <T>() => resp.json() as Promise<T>,
      buffer: async () => Buffer.from(await resp.arrayBuffer()),
    };
  } catch (err) {
    const mapped =
      (err as Error).name === 'AbortError'
        ? new UpstreamApiError('The storefront backend timed out. Please try again.', 504, 'TIMEOUT')
        : new UpstreamApiError('Unable to reach the storefront backend.', 502, 'NETWORK_ERROR');
    if (!options.skipCircuitBreaker) {
      recordCircuitFailure(target, mapped);
    }
    throw mapped;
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
    timeoutMs?: number;
    skipCircuitBreaker?: boolean;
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
  const reqTimeoutMs = options.timeoutMs ?? 15000;
  const reqOpts = { skipCircuitBreaker: options.skipCircuitBreaker };
  let response = await fetchWithTimeout(
    buildUrl(useQueryFirst),
    {
      method: options.method || 'GET',
      headers: {
        ...(useQueryFirst ? {} : { Authorization: `Basic ${auth}` }),
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'WooCommerce-Storefront/1.0',
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    },
    reqTimeoutMs,
    reqOpts
  );

  // Fallback for LiteSpeed/FastCGI hosts that strip Authorization headers on HTTPS
  if (!useQueryFirst && response.status === 401 && cfg.woo.storeUrl.startsWith('https://')) {
    response = await fetchWithTimeout(
      buildUrl(true),
      {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'WooCommerce-Storefront/1.0',
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      },
      reqTimeoutMs,
      reqOpts
    );
    if (response.ok) {
      preferWooQueryAuth = true;
    }
  }

  const rawText = await response.text();
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const looksLikeHtml = contentType.includes('text/html') || rawText.trimStart().startsWith('<');

  if (looksLikeHtml) {
    throw new UpstreamApiError(
      'WooCommerce REST endpoint returned HTML instead of JSON. Ensure WOOCOMMERCE_STORE_URL points directly to your WordPress backend.',
      response.ok ? 502 : response.status || 502,
      'UPSTREAM_HTML_RESPONSE'
    );
  }

  if (!response.ok) {
    let message = `WooCommerce API returned a non-JSON error (HTTP ${response.status}). Check that WOOCOMMERCE_STORE_URL points directly to your WordPress backend.`;
    let parsedErr = false;
    try {
      const errJson = JSON.parse(rawText) as { message?: string; code?: string };
      if (errJson?.message) {
        parsedErr = true;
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
    throw new UpstreamApiError(
      message,
      parsedErr ? response.status : 502,
      parsedErr ? 'WOOCOMMERCE_API_ERROR' : 'UPSTREAM_NON_JSON_RESPONSE'
    );
  }

  try {
    const data = JSON.parse(rawText) as T;
    return { data, headers: response.headers };
  } catch {
    throw new UpstreamApiError(
      'WooCommerce REST endpoint returned an invalid JSON response.',
      502,
      'UPSTREAM_INVALID_JSON'
    );
  }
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

export function isWooRestAuthOrPermissionError(err: unknown): boolean {
  if (!(err instanceof UpstreamApiError)) return false;
  return (
    err.statusCode === 401 ||
    err.statusCode === 403 ||
    err.code === 'WOOCOMMERCE_NOT_CONFIGURED'
  );
}

export async function wooStoreApiRequest<T>(
  endpoint: string,
  options: {
    method?: string;
    cartToken?: string;
    nonce?: string;
    cookies?: string;
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
    timeoutMs?: number;
    skipCircuitBreaker?: boolean;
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
  if (options.cookies) {
    headers['Cookie'] = options.cookies;
  }

  const response = await fetchWithTimeout(
    url.toString(),
    {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    },
    options.timeoutMs ?? 12000,
    { skipCircuitBreaker: options.skipCircuitBreaker }
  );

  const nextCartToken = response.headers.get('Cart-Token') || options.cartToken || null;
  const nextNonce = response.headers.get('Nonce') || options.nonce || null;

  if (nextCartToken && nextNonce) {
    storeApiNonceCache.set(nextCartToken, {
      nonce: nextNonce,
      expiresAt: Date.now() + 1000 * 60 * 10,
    });
  }

  const rawText = await response.text();
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const looksLikeHtml = contentType.includes('text/html') || rawText.trimStart().startsWith('<');

  if (looksLikeHtml) {
    throw new UpstreamApiError(
      'WooCommerce Store API returned HTML instead of JSON. Ensure WOOCOMMERCE_STORE_URL points directly to your WordPress backend.',
      response.ok ? 502 : response.status || 502,
      'UPSTREAM_HTML_RESPONSE'
    );
  }

  if (!response.ok) {
    if (response.status === 403 && options.cartToken) {
      storeApiNonceCache.delete(options.cartToken);
    }
    let message = `Store API returned a non-JSON error (HTTP ${response.status}). Check that WOOCOMMERCE_STORE_URL points directly to your WordPress backend.`;
    let parsedErr = false;
    try {
      const errJson = JSON.parse(rawText) as { message?: string };
      if (errJson?.message) {
        parsedErr = true;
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
    throw new UpstreamApiError(
      message,
      parsedErr ? response.status : 502,
      parsedErr ? 'STORE_API_ERROR' : 'UPSTREAM_NON_JSON_RESPONSE'
    );
  }

  try {
    const data = JSON.parse(rawText) as T;
    return { data, headers: response.headers, cartToken: nextCartToken, nonce: nextNonce };
  } catch {
    throw new UpstreamApiError(
      'WooCommerce Store API returned an invalid JSON response.',
      502,
      'UPSTREAM_INVALID_JSON'
    );
  }
}
