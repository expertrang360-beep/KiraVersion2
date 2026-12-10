import crypto from 'crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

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

export function getServerConfig(): AppServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  return {
    nodeEnv,
    isProduction,
    port: Number(process.env.PORT || 3000),
    siteUrl: normalizeUrl(process.env.APP_URL || process.env.SITE_URL) || 'https://kirasecretskincare1.com',
    sessionSecret: process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET,
    woo: {
      storeUrl: normalizeUrl(process.env.WOOCOMMERCE_STORE_URL) || 'https://kirasecretskincare1.com',
      consumerKey: (process.env.WOOCOMMERCE_CONSUMER_KEY || '').trim(),
      consumerSecret: (process.env.WOOCOMMERCE_CONSUMER_SECRET || '').trim(),
      webhookSecret: (process.env.WOOCOMMERCE_WEBHOOK_SECRET || '').trim(),
      apiVersion: (process.env.WOOCOMMERCE_API_VERSION || 'wc/v3').trim(),
    },
    wordpress: {
      jwtEndpoint: normalizeUrl(process.env.WORDPRESS_JWT_ENDPOINT),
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
  return !cfg.isProduction && !isWooRestConfigured(cfg);
}

export function assertWooConfiguredInProd(cfg = getServerConfig()): void {
  if (cfg.isProduction && !isWooStoreConfigured(cfg)) {
    const err = new Error('WooCommerce store URL is not configured in production.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { code?: string }).code = 'WOOCOMMERCE_NOT_CONFIGURED';
    throw err;
  }
}
