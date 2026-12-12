import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

function getPersistentSessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const secretPath = path.resolve(process.cwd(), '.data/kira-session-secret.key');
  try {
    if (fs.existsSync(secretPath)) {
      const saved = fs.readFileSync(secretPath, 'utf8').trim();
      if (saved) return saved;
    }
  } catch {}
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    const dir = path.dirname(secretPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(secretPath, generated, 'utf8');
  } catch {}
  return generated;
}

const PERSISTENT_SESSION_SECRET = getPersistentSessionSecret();

export interface AppServerConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  siteUrl: string;
  sessionSecret: string;
  woo: {
    storeUrl: string;
    consumerKey: string;
    consumerSecret: string;
    webhookSecret: string;
    apiVersion: string;
  };
  wordpress: {
    jwtEndpoint: string;
    adminAppUser: string;
    adminAppPassword: string;
  };
  nomba: {
    apiBaseUrl: string;
    clientId: string;
    secretKey: string;
    accountId: string;
    publicKey: string;
    webhookSecret: string;
  };
  adminPasscode: string;
}

export const DEFAULT_WOO_BACKEND_URL = 'https://wp.kirasecretskincare1.com';
const LEGACY_STOREFRONT_HOSTS = new Set(['kirasecretskincare1.com', 'www.kirasecretskincare1.com']);

function normalizeUrl(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function normalizeWooStoreUrl(raw: string | undefined): string {
  const base = normalizeUrl(raw) || DEFAULT_WOO_BACKEND_URL;
  const cleaned = base.replace(/\/wp-json(?:\/.*)?$/i, '');
  try {
    const parsed = new URL(cleaned);
    if (LEGACY_STOREFRONT_HOSTS.has(parsed.hostname.toLowerCase())) {
      return DEFAULT_WOO_BACKEND_URL;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return cleaned;
  }
}

export function resolveWooMediaUrl(rawUrl: string | undefined | null, cfg = getServerConfig()): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  const backendOrigin = cfg.woo.storeUrl || DEFAULT_WOO_BACKEND_URL;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isLegacyHost = LEGACY_STOREFRONT_HOSTS.has(host);
    const isWpAssetOrDownload =
      parsed.pathname.startsWith('/wp-content/') ||
      parsed.pathname.startsWith('/wp-includes/') ||
      parsed.searchParams.has('download_file');

    if (isLegacyHost && isWpAssetOrDownload) {
      const target = new URL(backendOrigin);
      parsed.protocol = target.protocol;
      parsed.host = target.host;
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

function normalizeWooApiVersion(raw: string | undefined): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/^wp-json\//i, '');
  if (!cleaned) return 'wc/v3';
  if (/^v?[123]$/i.test(cleaned)) {
    const num = cleaned.replace(/^v/i, '');
    return num === '2' ? 'wc/v2' : 'wc/v3';
  }
  if (cleaned === 'wc/v2' || cleaned === 'wc/v3') return cleaned;
  return 'wc/v3';
}

function normalizeWordPressJwtEndpoint(raw: string | undefined): string {
  const normalized = normalizeUrl(raw);
  if (!normalized) return '';
  try {
    const parsed = new URL(normalized);
    if (LEGACY_STOREFRONT_HOSTS.has(parsed.hostname.toLowerCase())) {
      const target = new URL(DEFAULT_WOO_BACKEND_URL);
      parsed.protocol = target.protocol;
      parsed.host = target.host;
      return parsed.toString().replace(/\/+$/, '');
    }
    return normalized;
  } catch {
    return normalized;
  }
}

export function getServerConfig(): AppServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  return {
    nodeEnv,
    isProduction,
    port: Number(process.env.PORT || 3000),
    siteUrl: normalizeUrl(process.env.APP_URL || process.env.SITE_URL) || 'https://kirasecretskincare1.com',
    sessionSecret: process.env.SESSION_SECRET || PERSISTENT_SESSION_SECRET,
    woo: {
      storeUrl: normalizeWooStoreUrl(process.env.WOOCOMMERCE_STORE_URL),
      consumerKey: (process.env.WOOCOMMERCE_CONSUMER_KEY || '').trim(),
      consumerSecret: (process.env.WOOCOMMERCE_CONSUMER_SECRET || '').trim(),
      webhookSecret: (process.env.WOOCOMMERCE_WEBHOOK_SECRET || '').trim(),
      apiVersion: normalizeWooApiVersion(process.env.WOOCOMMERCE_API_VERSION),
    },
    wordpress: {
      jwtEndpoint: normalizeWordPressJwtEndpoint(process.env.WORDPRESS_JWT_ENDPOINT),
      adminAppUser: (process.env.WORDPRESS_ADMIN_APP_USER || '').trim(),
      adminAppPassword: (process.env.WORDPRESS_ADMIN_APP_PASSWORD || '').trim(),
    },
    nomba: {
      apiBaseUrl: normalizeUrl(process.env.NOMBA_API_BASE_URL) || 'https://api.nomba.com',
      clientId: (process.env.NOMBA_CLIENT_ID || '').trim(),
      secretKey: (process.env.NOMBA_SECRET_KEY || '').trim(),
      accountId: (process.env.NOMBA_ACCOUNT_ID || '').trim(),
      publicKey: (process.env.NOMBA_PUBLIC_KEY || '').trim(),
      webhookSecret: (process.env.NOMBA_WEBHOOK_SECRET || '').trim(),
    },
    adminPasscode: (process.env.ADMIN_PASSCODE || '').trim(),
  };
}

export function isWooStoreConfigured(cfg = getServerConfig()): boolean {
  return Boolean(cfg.woo.storeUrl);
}

export function isWooRestConfigured(cfg = getServerConfig()): boolean {
  return Boolean(cfg.woo.storeUrl && cfg.woo.consumerKey && cfg.woo.consumerSecret);
}

export function isNombaConfigured(cfg = getServerConfig()): boolean {
  return Boolean(cfg.nomba.clientId && cfg.nomba.secretKey && cfg.nomba.accountId);
}

export function isDevFixtureMode(cfg = getServerConfig()): boolean {
  return !isWooRestConfigured(cfg);
}

export function assertWooConfiguredInProd(_cfg = getServerConfig()): void {
  // Graceful fallback: never throw in production if WooCommerce is unconfigured; use dev fixtures instead.
}
