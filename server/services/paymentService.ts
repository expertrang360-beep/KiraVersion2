import crypto from 'crypto';
import { catalogCache } from '../cache';
import { getServerConfig, isNombaConfigured, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { fetchWithTimeout, UpstreamApiError, wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { hasProcessedIdempotencyKey, markIdempotencyKey, sanitizePlainText } from '../security';
import type {
  BankAccountDetail,
  PaymentConfiguration,
  PaymentGatewayInfo,
  PaymentMethodConfig,
  PaymentMethodType,
  WesternUnionDetails,
} from '../../src/types/commerce';
import { getOrderForPaymentVerification, markOrderAsPaid } from './orderService';

interface WooGatewayRaw {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
  method_supports?: string[];
  settings?: {
    instructions?: { value?: string };
    accounts?: { value?: unknown };
  };
}

const DEFAULT_PAYMENT_CONFIG: PaymentConfiguration = {
  methods: [
    {
      id: 'bacs',
      type: 'bank_transfer',
      title: 'Direct Bank Transfer / MoneyGram, Ria & Western Union',
      description:
        'Pay directly via bank transfer or international remittance (Sendwave, WorldRemit, LemFi, Remitly, TapTap Send, Small World, MoneyGram, Ria, Western Union).',
      instructions:
        'Make your payment directly into our bank account. Please use your Order Number as the Payment Reference. Your order will not be shipped until the funds have cleared in our account.',
      enabled: true,
      isDefault: true,
      sortOrder: 1,
      supportedCurrencies: ['NGN', 'USD'],
      bankAccounts: [
        {
          id: 'acct-access-ngn',
          bankName: 'Access Bank',
          accountName: 'KIRASECRET SKINCARE',
          accountNumber: '1486070367',
          currency: 'NGN',
          routingOrSwift: 'Sendwave / WorldRemit / Remitly / TapTap Send / LemFi',
        },
        {
          id: 'acct-uba-remit',
          bankName: 'United Bank for Africa (UBA)',
          accountName: 'SAMUEL UGOCHUKWU KANU',
          accountNumber: '2334898830',
          currency: 'NGN',
          routingOrSwift: 'MoneyGram / Ria / Western Union',
        },
      ],
      remittanceDetails: {
        receiverName: 'SAMUEL UGOCHUKWU KANU (Access Bank: KIRASECRET SKINCARE)',
        receiverCity: 'Lagos',
        receiverCountry: 'Nigeria',
        payoutCurrency: 'NGN / USD',
        mtcnInstruction:
          'Include your Order Number as payment reference. Contact +2347036535661 or Kirasecretskincare@gmail.com with transfer confirmation.',
      },
    },
    {
      id: 'nomba',
      type: 'online-gateway',
      title: 'Nomba Checkout (Cards, Bank Transfer & USSD)',
      description:
        'Pay with Card (Mastercard, Visa, Verve & Amex) and Bank Transfer payments via Nomba.',
      instructions:
        'You will be redirected to Nomba’s secure full-page checkout to complete your payment.',
      enabled: true,
      isDefault: false,
      sortOrder: 2,
      supportedCurrencies: ['NGN', 'USD'],
    },
  ],
  updatedAt: new Date().toISOString(),
};

function getGatewayPriorityRank(gateway: PaymentGatewayInfo): number {
  const id = gateway.id.toLowerCase();
  if (id === 'bacs' || id === 'bank_transfer' || gateway.type === 'bank_transfer') return 1;
  if (id === 'nomba' || id.includes('nomba') || gateway.type === 'online-gateway') return 2;
  return 99;
}

function sortPaymentGatewaysByPriority(list: PaymentGatewayInfo[]): PaymentGatewayInfo[] {
  return [...list].sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return getGatewayPriorityRank(a) - getGatewayPriorityRank(b);
  });
}

function clonePaymentConfig(cfg: PaymentConfiguration): PaymentConfiguration {
  return JSON.parse(JSON.stringify(cfg)) as PaymentConfiguration;
}

let activePaymentConfig: PaymentConfiguration = clonePaymentConfig(DEFAULT_PAYMENT_CONFIG);
let hasCustomAdminPaymentConfig = false;

function sanitizeMethodId(raw: string, fallback: string): string {
  const cleaned = sanitizePlainText(raw, 48)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function sanitizeMethodType(raw: unknown): PaymentMethodType {
  if (
    raw === 'online-gateway' ||
    raw === 'bank_transfer' ||
    raw === 'western_union' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return 'custom';
}

function sanitizeBankAccounts(input: unknown): BankAccountDetail[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 8).map((acct, idx) => {
    const a = (acct || {}) as Partial<BankAccountDetail>;
    return {
      id: sanitizeMethodId(String(a.id || `acct-${idx + 1}`), `acct-${idx + 1}`),
      bankName: sanitizePlainText(String(a.bankName || ''), 100) || 'Bank Name',
      accountName: sanitizePlainText(String(a.accountName || ''), 120) || 'Account Name',
      accountNumber: sanitizePlainText(String(a.accountNumber || ''), 48),
      currency: sanitizePlainText(String(a.currency || 'NGN'), 8).toUpperCase() || 'NGN',
      routingOrSwift: sanitizePlainText(String(a.routingOrSwift || ''), 48),
    };
  });
}

function sanitizeRemittanceDetails(input: unknown): WesternUnionDetails | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const d = input as Partial<WesternUnionDetails>;
  return {
    receiverName: sanitizePlainText(String(d.receiverName || ''), 120),
    receiverCity: sanitizePlainText(String(d.receiverCity || ''), 80),
    receiverCountry: sanitizePlainText(String(d.receiverCountry || ''), 80),
    payoutCurrency: sanitizePlainText(String(d.payoutCurrency || 'USD'), 8).toUpperCase() || 'USD',
    mtcnInstruction: sanitizePlainText(String(d.mtcnInstruction || ''), 400),
  };
}

export function getPublicPaymentConfiguration(): PaymentConfiguration {
  const enabledSorted = clonePaymentConfig(activePaymentConfig).methods
    .filter((m) => m.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    methods: enabledSorted,
    updatedAt: activePaymentConfig.updatedAt,
  };
}

export function getAdminPaymentConfiguration(): {
  configuration: PaymentConfiguration;
  nombaEnv: {
    configured: boolean;
    missingVariables: string[];
  };
} {
  const cfg = getServerConfig();
  const missingVariables: string[] = [];
  if (!cfg.nomba.clientId) missingVariables.push('NOMBA_CLIENT_ID');
  if (!cfg.nomba.secretKey) missingVariables.push('NOMBA_SECRET_KEY');
  if (!cfg.nomba.accountId) missingVariables.push('NOMBA_ACCOUNT_ID');

  const copy = clonePaymentConfig(activePaymentConfig);
  copy.methods.sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    configuration: copy,
    nombaEnv: {
      configured: isNombaConfigured(cfg),
      missingVariables,
    },
  };
}

export function updatePaymentConfiguration(input: {
  methods?: PaymentMethodConfig[];
}): PaymentConfiguration {
  if (!Array.isArray(input.methods) || input.methods.length === 0) {
    throw new UpstreamApiError(
      'At least one payment method must remain configured.',
      400,
      'INVALID_PAYMENT_CONFIG'
    );
  }

  const seenIds = new Set<string>();
  const sanitizedMethods: PaymentMethodConfig[] = input.methods.slice(0, 12).map((raw, idx) => {
    const type = sanitizeMethodType(raw.type);
    let id = sanitizeMethodId(raw.id, `method_${idx + 1}`);
    while (seenIds.has(id)) {
      id = `${id}_${idx + 1}`;
    }
    seenIds.add(id);

    const currencies = Array.isArray(raw.supportedCurrencies)
      ? raw.supportedCurrencies
          .map((c) => sanitizePlainText(String(c), 6).toUpperCase())
          .filter((c) => c === 'NGN' || c === 'USD')
          .slice(0, 2)
      : ['NGN', 'USD'];

    const method: PaymentMethodConfig = {
      id,
      type,
      title: sanitizePlainText(raw.title, 120) || `Payment Method ${idx + 1}`,
      description: sanitizePlainText(raw.description, 320),
      instructions: sanitizePlainText(raw.instructions, 600),
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
      isDefault: Boolean(raw.isDefault),
      sortOrder:
        typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
          ? Math.max(1, Math.min(99, Math.round(raw.sortOrder)))
          : idx + 1,
      supportedCurrencies: currencies.length ? currencies : ['NGN'],
    };

    if (type === 'bank_transfer') {
      method.bankAccounts = sanitizeBankAccounts(raw.bankAccounts);
    } else if (type === 'western_union') {
      method.remittanceDetails = sanitizeRemittanceDetails(raw.remittanceDetails) || {
        receiverName: '',
        receiverCity: '',
        receiverCountry: '',
        payoutCurrency: 'USD',
        mtcnInstruction: '',
      };
    }

    return method;
  });

  if (!sanitizedMethods.some((m) => m.enabled)) {
    throw new UpstreamApiError(
      'At least one payment method must be enabled for checkout.',
      400,
      'NO_ENABLED_PAYMENT_METHOD'
    );
  }

  // Guarantee exactly one enabled default method
  let foundDefault = false;
  for (const m of sanitizedMethods) {
    if (m.enabled && m.isDefault && !foundDefault) {
      foundDefault = true;
    } else {
      m.isDefault = false;
    }
  }
  if (!foundDefault) {
    const firstEnabled = sanitizedMethods.find((m) => m.enabled);
    if (firstEnabled) firstEnabled.isDefault = true;
  }

  sanitizedMethods.sort((a, b) => a.sortOrder - b.sortOrder);

  hasCustomAdminPaymentConfig = true;
  activePaymentConfig = {
    methods: sanitizedMethods,
    updatedAt: new Date().toISOString(),
  };

  catalogCache.invalidatePrefix('payment:');
  return clonePaymentConfig(activePaymentConfig);
}

export function resetPaymentConfiguration(): PaymentConfiguration {
  hasCustomAdminPaymentConfig = false;
  activePaymentConfig = clonePaymentConfig({
    ...DEFAULT_PAYMENT_CONFIG,
    updatedAt: new Date().toISOString(),
  });
  catalogCache.invalidatePrefix('payment:');
  return clonePaymentConfig(activePaymentConfig);
}

export function getConfiguredPaymentMethod(methodId: string): PaymentMethodConfig | null {
  if (!hasCustomAdminPaymentConfig && isWooRestConfigured()) {
    return null;
  }
  const clean = sanitizePlainText(methodId, 60).toLowerCase();
  const normalized = clean === 'bank_transfer' ? 'bacs' : clean;
  return (
    activePaymentConfig.methods.find(
      (m) => m.enabled && (m.id.toLowerCase() === clean || m.id.toLowerCase() === normalized)
    ) || null
  );
}

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&#038;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#8217;/g, '’')
    .replace(/&#8211;/g, '–')
    .replace(/&ndash;/g, '–');
}

function stripHtmlTags(raw: string): string {
  return decodeEntities(raw.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseWooBacsDetails(g: WooGatewayRaw): {
  bankAccounts: BankAccountDetail[];
  remittanceDetails?: WesternUnionDetails;
  instructions: string;
  description: string;
} {
  const rawDescription = stripHtmlTags(g.description || '');
  const rawInstructions = stripHtmlTags(g.settings?.instructions?.value || '');
  const combined = `${rawDescription}\n${rawInstructions}`.trim();

  const bankAccounts: BankAccountDetail[] = [];

  // 1. Check structured WooCommerce settings.accounts if exposed by REST
  const rawSettingsAccounts = g.settings?.accounts?.value;
  if (Array.isArray(rawSettingsAccounts)) {
    rawSettingsAccounts.forEach((entry, idx) => {
      const a = (entry || {}) as Record<string, unknown>;
      const accountNumber = sanitizePlainText(String(a.account_number || a.iban || ''), 48);
      const bankName = sanitizePlainText(String(a.bank_name || ''), 100);
      const accountName = sanitizePlainText(String(a.account_name || ''), 120);
      if (accountNumber || bankName) {
        bankAccounts.push({
          id: `woo-bacs-${idx + 1}`,
          bankName: bankName || 'Bank Account',
          accountName: accountName || 'Kira Secret Skincare',
          accountNumber,
          currency: 'NGN',
          routingOrSwift: sanitizePlainText(String(a.sort_code || a.bic || ''), 48),
        });
      }
    });
  }

  // 2. Parse structured accounts written in WooCommerce BACS gateway description/instructions
  if (bankAccounts.length === 0 && combined) {
    const primaryMatch = combined.match(
      /Name:\s*([A-Z0-9 .,'&-]+?)\s*Bank Name:\s*([A-Z0-9 .,'&-]+?)\s*Account Number:\s*(\d{8,16})/i
    );
    if (primaryMatch) {
      bankAccounts.push({
        id: 'woo-bacs-primary',
        accountName: sanitizePlainText(primaryMatch[1], 120),
        bankName: sanitizePlainText(primaryMatch[2], 100),
        accountNumber: sanitizePlainText(primaryMatch[3], 48),
        currency: 'NGN',
        routingOrSwift: 'Direct Bank Transfer / Sendwave / WorldRemit / Remitly / TapTap Send / LemFi',
      });
    }

    const remittanceMatch = combined.match(
      /First name:\s*([A-Z0-9 .'-]+?)\s*Middle name:\s*([A-Z0-9 .'-]+?)\s*Surname:\s*([A-Z0-9 .'-]+?)\s*Account Number:\s*(\d{8,16})[\s\S]*?BANK name:\s*([A-Z0-9 .,'()&-]+?)(?=City|,|\n|$)/i
    );
    if (remittanceMatch) {
      const fullName = [remittanceMatch[1], remittanceMatch[2], remittanceMatch[3]]
        .map((p) => p.trim())
        .filter(Boolean)
        .join(' ');
      bankAccounts.push({
        id: 'woo-bacs-remittance',
        accountName: sanitizePlainText(fullName, 120),
        bankName: sanitizePlainText(remittanceMatch[5], 100),
        accountNumber: sanitizePlainText(remittanceMatch[4], 48),
        currency: 'NGN',
        routingOrSwift: 'MoneyGram / Ria / Western Union',
      });
    }
  }

  const emailMatch = combined.match(/Email:\s*([^\s,;]+@[^\s,;]+)/i);
  const phoneMatch = combined.match(/(?:Telephone|Phone number):\s*([+\d\s()-]{8,20})/i);

  let remittanceDetails: WesternUnionDetails | undefined;
  if (/money\s*gram|western\s*union|ria|sendwave|worldremit/i.test(combined)) {
    const secondary = bankAccounts[1] || bankAccounts[0];
    remittanceDetails = {
      receiverName: secondary?.accountName || 'Kira Secret Skincare',
      receiverCity: 'Lagos',
      receiverCountry: 'Nigeria',
      payoutCurrency: 'NGN / USD',
      mtcnInstruction: [
        phoneMatch ? `Tel: ${sanitizePlainText(phoneMatch[1], 30)}` : '',
        emailMatch ? `Email: ${sanitizePlainText(emailMatch[1], 80)}` : '',
        'Include your Order Number as payment reference.',
      ]
        .filter(Boolean)
        .join(' · '),
    };
  }

  return {
    bankAccounts,
    remittanceDetails,
    instructions: rawInstructions || rawDescription,
    description: rawDescription,
  };
}

function mapAdminMethodToGateway(
  method: PaymentMethodConfig,
  nombaReady: boolean,
  storePaymentMethods: string[] = []
): PaymentGatewayInfo {
  const isNomba = method.type === 'online-gateway' || method.id.toLowerCase().includes('nomba');
  const idLower = method.id.toLowerCase();
  const inStoreApi =
    storePaymentMethods.includes(idLower) ||
    (idLower === 'bank_transfer' && storePaymentMethods.includes('bacs'));

  return {
    id: method.id,
    type: method.type,
    title: method.title,
    description: method.description,
    instructions: method.instructions,
    enabled: method.enabled,
    isDefault: Boolean(method.isDefault),
    supportsStoreApi: inStoreApi,
    requiresServerBridge: isNomba,
    configured: isNomba ? nombaReady || inStoreApi || isWooRestConfigured() : true,
    supportedCurrencies: method.supportedCurrencies,
    bankAccounts: method.bankAccounts,
    remittanceDetails: method.remittanceDetails,
    configurationNotes:
      isNomba && !nombaReady && !inStoreApi && !isWooRestConfigured()
        ? 'Nomba API keys await server configuration. Choose Direct Bank Transfer if paying manually.'
        : undefined,
  };
}

export async function inspectPaymentGateways(): Promise<PaymentGatewayInfo[]> {
  const cfg = getServerConfig();
  const nombaReady = isNombaConfigured(cfg);

  const configuredMethods = [...activePaymentConfig.methods].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );

  const cached = catalogCache.get<PaymentGatewayInfo[]>('payment:gateways');
  if (cached && !hasCustomAdminPaymentConfig) return cached;

  if (isWooRestConfigured(cfg)) {
    try {
      const { data } = await wooRestRequest<WooGatewayRaw[]>('payment_gateways');
      const wooEnabled = data.filter((g) => g.enabled);

      const byId = new Map<string, PaymentGatewayInfo>();

      // Map live WooCommerce gateways first so store bank details & Nomba stay authentic
      for (const g of wooEnabled) {
        const key = g.id.toLowerCase();
        const adminOverride = hasCustomAdminPaymentConfig
          ? configuredMethods.find(
              (m) => m.id.toLowerCase() === key || (key === 'bacs' && m.id.toLowerCase() === 'bank_transfer')
            )
          : undefined;

        if (adminOverride) {
          if (!adminOverride.enabled) continue;
          byId.set(key, {
            ...mapAdminMethodToGateway(adminOverride, nombaReady),
            id: g.id,
          });
          continue;
        }

        const isNomba = key.includes('nomba');
        const isBacs = key === 'bacs' || key.includes('bank');
        const supportsBlocks = Boolean(g.method_supports?.includes('woocommerce_blocks'));
        const bacsParsed = isBacs ? parseWooBacsDetails(g) : null;
        const rawDesc = stripHtmlTags(g.description || '');
        const rawInstr = stripHtmlTags(g.settings?.instructions?.value || '');

        byId.set(key, {
          id: g.id,
          type: isNomba ? 'online-gateway' : isBacs ? 'bank_transfer' : 'custom',
          title: decodeEntities(sanitizePlainText(g.title, 160)),
          description: bacsParsed?.description || rawDesc,
          instructions: bacsParsed?.instructions || rawInstr || rawDesc,
          enabled: g.enabled,
          isDefault: isBacs,
          supportsStoreApi: supportsBlocks,
          requiresServerBridge: isNomba,
          configured: isNomba ? nombaReady || isWooRestConfigured(cfg) || supportsBlocks : true,
          supportedCurrencies: ['NGN', 'USD'],
          ...(bacsParsed?.bankAccounts.length ? { bankAccounts: bacsParsed.bankAccounts } : {}),
          ...(bacsParsed?.remittanceDetails ? { remittanceDetails: bacsParsed.remittanceDetails } : {}),
        });
      }

      // Include any additional admin-only custom methods when explicitly customized
      if (hasCustomAdminPaymentConfig) {
        for (const m of configuredMethods) {
          const key = m.id.toLowerCase();
          if (!m.enabled) continue;
          if (key === 'bank_transfer' && byId.has('bacs')) continue;
          if (!byId.has(key)) {
            byId.set(key, mapAdminMethodToGateway(m, nombaReady));
          }
        }
      }

      const mapped = sortPaymentGatewaysByPriority(Array.from(byId.values()));
      catalogCache.set('payment:gateways', mapped, 1000 * 60 * 5);
      return mapped;
    } catch {
      // Fall back to Store API payment_methods + configured storefront gateways when REST lacks permissions
    }
  }

  let storePaymentMethods: string[] = [];
  if (isWooStoreConfigured(cfg)) {
    try {
      const storeCart = await wooStoreApiRequest<{ payment_methods?: string[] }>('cart', {
        timeoutMs: 6500,
      });
      if (Array.isArray(storeCart.data?.payment_methods)) {
        storePaymentMethods = storeCart.data.payment_methods
          .map((m) => String(m || '').trim().toLowerCase())
          .filter(Boolean);
      }
    } catch {
      // Keep default configured methods if Store API cart probe times out
    }
  }

  const fallbackById = new Map<string, PaymentGatewayInfo>();
  for (const m of configuredMethods) {
    if (!m.enabled) continue;
    const key = m.id.toLowerCase();
    fallbackById.set(key, mapAdminMethodToGateway(m, nombaReady, storePaymentMethods));
  }

  for (const storeId of storePaymentMethods) {
    const normalized = storeId === 'bank_transfer' ? 'bacs' : storeId;
    if (fallbackById.has(normalized) || (normalized === 'bacs' && fallbackById.has('bank_transfer'))) {
      continue;
    }
    const isNomba = normalized.includes('nomba');
    const isBacs = normalized === 'bacs' || normalized.includes('bank');
    fallbackById.set(normalized, {
      id: storeId,
      type: isNomba ? 'online-gateway' : isBacs ? 'bank_transfer' : 'custom',
      title: isNomba ? 'Nomba Checkout' : isBacs ? 'Direct Bank Transfer' : storeId.toUpperCase(),
      description: '',
      instructions: '',
      enabled: true,
      isDefault: isBacs,
      supportsStoreApi: true,
      requiresServerBridge: isNomba,
      configured: true,
      supportedCurrencies: ['NGN', 'USD'],
    });
  }

  const fallbackList = sortPaymentGatewaysByPriority(Array.from(fallbackById.values()));
  catalogCache.set('payment:gateways', fallbackList, 1000 * 60 * 2);
  return fallbackList;
}

export async function inspectPaymentTokenCapabilities(): Promise<{
  supported: boolean;
  reason: string;
  supportedGateways: Array<{ id: string; title: string; supportsTokenization: boolean }>;
}> {
  const cfg = getServerConfig();
  if (!isWooRestConfigured(cfg)) {
    const publicGateways = await inspectPaymentGateways().catch(() => []);
    return {
      supported: false,
      reason:
        'Saved payment method tokenization is not enabled on the active payment gateways (Nomba Checkout Redirect, Direct Bank Transfer, and Western Union). Payment details are entered securely during checkout without storing card numbers.',
      supportedGateways: publicGateways.map((g) => ({
        id: g.id,
        title: g.title,
        supportsTokenization: false,
      })),
    };
  }

  try {
    const { data } = await wooRestRequest<WooGatewayRaw[]>('payment_gateways');
    const enabledGateways = data.filter((g) => g.enabled);
    const supportedGateways = enabledGateways.map((g) => ({
      id: g.id,
      title: decodeEntities(sanitizePlainText(g.title, 120)),
      supportsTokenization: Boolean(g.method_supports?.includes('tokenization')),
    }));
    const anySupported = supportedGateways.some((g) => g.supportsTokenization);
    return {
      supported: anySupported,
      reason: anySupported
        ? 'Tokenized payment methods are supported by an active WooCommerce gateway.'
        : 'None of the currently enabled WooCommerce payment gateways support saved card tokenization. You can pay securely at checkout using Nomba Checkout, Direct Bank Transfer, or Western Union.',
      supportedGateways,
    };
  } catch {
    const publicGateways = await inspectPaymentGateways().catch(() => []);
    return {
      supported: false,
      reason:
        'None of the currently enabled WooCommerce payment gateways support saved card tokenization. You can pay securely at checkout using Nomba Checkout or Direct Bank Transfer.',
      supportedGateways: publicGateways.map((g) => ({
        id: g.id,
        title: g.title,
        supportsTokenization: false,
      })),
    };
  }
}

async function getNombaAccessToken(): Promise<string> {
  const cfg = getServerConfig();
  if (!isNombaConfigured(cfg)) {
    throw new UpstreamApiError(
      'Nomba payment gateway is not configured. Please set NOMBA_CLIENT_ID, NOMBA_SECRET_KEY, and NOMBA_ACCOUNT_ID on the server.',
      503,
      'NOMBA_NOT_CONFIGURED'
    );
  }

  const resp = await fetchWithTimeout(`${cfg.nomba.apiBaseUrl}/v1/auth/token/issue`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      accountId: cfg.nomba.accountId,
    },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: cfg.nomba.clientId,
      client_secret: cfg.nomba.secretKey,
    }),
  });

  if (!resp.ok) {
    throw new UpstreamApiError('Unable to authenticate with Nomba payment gateway.', 502, 'NOMBA_AUTH_FAILED');
  }

  const json = (await resp.json()) as { data?: { access_token?: string } };
  const token = json?.data?.access_token;
  if (!token) {
    throw new UpstreamApiError('Nomba did not return an access token.', 502, 'NOMBA_TOKEN_MISSING');
  }
  return token;
}

export function extractAllowedNombaCheckoutUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'pay.nomba.com' || host === 'sandbox.nomba.com' || host.endsWith('.nomba.com')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function mergeSetCookieJar(
  jar: Map<string, string>,
  headers: Headers
): void {
  const list =
    (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() || [];
  for (const raw of list) {
    const pair = raw.split(';')[0] || '';
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      const k = pair.slice(0, eqIdx).trim();
      const v = pair.slice(eqIdx + 1).trim();
      jar.set(k, `${k}=${v}`);
    }
  }
}

async function initiateWooCommerceOrderPayNomba(
  orderId: number,
  orderKey: string,
  billingEmail?: string
): Promise<{
  checkoutLink: string;
  orderReference: string;
  source: 'woocommerce-nomba-gateway';
}> {
  const cfg = getServerConfig();
  if (!cfg.woo.storeUrl || !orderKey) {
    throw new UpstreamApiError(
      'Unable to connect to WooCommerce Nomba payment gateway for this order.',
      503,
      'NOMBA_NOT_CONFIGURED'
    );
  }

  const cleanKey = sanitizePlainText(orderKey, 120);
  const payUrl = `${cfg.woo.storeUrl}/checkout/order-pay/${encodeURIComponent(String(orderId))}/?pay_for_order=true&key=${encodeURIComponent(cleanKey)}`;
  const cookieJar = new Map<string, string>();

  const pageResp = await fetchWithTimeout(
    payUrl,
    {
      method: 'GET',
      headers: { Accept: 'text/html' },
    },
    15000
  );

  if (!pageResp.ok) {
    throw new UpstreamApiError(
      'Unable to load the order payment session from WooCommerce.',
      502,
      'WOO_ORDER_PAY_LOAD_FAILED'
    );
  }

  mergeSetCookieJar(cookieJar, pageResp.headers);
  let html = await pageResp.text();

  // WooCommerce requires billing email confirmation on older guest order-pay links
  let nonceMatch = html.match(/name=["']woocommerce-pay-nonce["']\s+value=["']([^"']+)["']/i);
  if (!nonceMatch?.[1] && /check_submission/i.test(html) && billingEmail) {
    const checkNonce = html.match(
      /name=["']check_submission["']\s+value=["']([^"']+)["']/i
    )?.[1];
    if (checkNonce) {
      const verifyForm = new URLSearchParams({
        check_submission: checkNonce,
        _wp_http_referer: `/checkout/order-pay/${orderId}/?pay_for_order=true&key=${cleanKey}`,
        email: billingEmail,
        verify: '1',
      });
      const verifyResp = await fetchWithTimeout(
        payUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            ...(cookieJar.size ? { Cookie: Array.from(cookieJar.values()).join('; ') } : {}),
          },
          body: verifyForm.toString(),
        },
        15000
      );
      mergeSetCookieJar(cookieJar, verifyResp.headers);
      html = await verifyResp.text();
      nonceMatch = html.match(/name=["']woocommerce-pay-nonce["']\s+value=["']([^"']+)["']/i);
    }
  }

  if (!nonceMatch?.[1]) {
    throw new UpstreamApiError(
      'Order payment session could not be initialized on WooCommerce.',
      502,
      'WOO_ORDER_PAY_NONCE_MISSING'
    );
  }

  const form = new URLSearchParams({
    payment_method: 'nomba',
    woocommerce_pay: '1',
    'woocommerce-pay-nonce': nonceMatch[1],
    _wp_http_referer: `/checkout/order-pay/${orderId}/?pay_for_order=true&key=${cleanKey}`,
    terms: 'on',
    'terms-field': '1',
  });

  const postResp = await fetchWithTimeout(
    payUrl,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(cookieJar.size ? { Cookie: Array.from(cookieJar.values()).join('; ') } : {}),
      },
      body: form.toString(),
      redirect: 'manual',
    },
    18000
  );

  const location = postResp.headers.get('location') || '';
  const safeCheckoutLink = extractAllowedNombaCheckoutUrl(location);
  if (!safeCheckoutLink) {
    throw new UpstreamApiError(
      'WooCommerce Nomba gateway did not return a valid Nomba checkout session URL.',
      502,
      'NOMBA_LINK_MISSING'
    );
  }

  const parsed = new URL(safeCheckoutLink);
  const pathParts = parsed.pathname.split('/').filter(Boolean);
  const orderReference = sanitizePlainText(pathParts[pathParts.length - 1] || `WOO-${orderId}`, 120);

  return {
    checkoutLink: safeCheckoutLink,
    orderReference,
    source: 'woocommerce-nomba-gateway',
  };
}

export async function initiateNombaPayment(input: {
  orderId: number;
  customerEmail: string;
  callbackUrl: string;
}): Promise<{
  checkoutLink: string;
  orderReference: string;
  source: 'nomba-direct' | 'woocommerce-nomba-gateway';
}> {
  const cfg = getServerConfig();
  const order = await getOrderForPaymentVerification(input.orderId);
  const amount = Number(order.total);
  const currency = order.currency || 'NGN';
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new UpstreamApiError('Invalid order amount for payment.', 400, 'INVALID_AMOUNT');
  }

  if (!isNombaConfigured(cfg)) {
    const wooOrderKey = 'order_key' in order && order.order_key ? String(order.order_key) : '';
    const orderBillingEmail = order.billing?.email || input.customerEmail;
    if (wooOrderKey && cfg.woo.storeUrl) {
      return initiateWooCommerceOrderPayNomba(input.orderId, wooOrderKey, orderBillingEmail);
    }
    throw new UpstreamApiError(
      'Nomba payment credentials are not configured yet. Configure NOMBA_CLIENT_ID, NOMBA_SECRET_KEY, and NOMBA_ACCOUNT_ID to initiate live checkout.',
      503,
      'NOMBA_NOT_CONFIGURED'
    );
  }

  const orderReference = `KIRA-${input.orderId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const accessToken = await getNombaAccessToken();

  const normalizedCurrency = (currency || 'NGN').toUpperCase();

  const resp = await fetchWithTimeout(`${cfg.nomba.apiBaseUrl}/v1/checkout/order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      accountId: cfg.nomba.accountId,
    },
    body: JSON.stringify({
      order: {
        orderReference,
        customerId: String(input.orderId),
        callbackUrl: input.callbackUrl,
        customerEmail: input.customerEmail,
        amount: amount.toFixed(2),
        currency: normalizedCurrency,
      },
      tokenizeCard: false,
    }),
  });

  if (!resp.ok) {
    let detail = '';
    try {
      const errBody = (await resp.json()) as { description?: string; message?: string };
      detail = errBody?.description || errBody?.message || '';
    } catch {
      // ignore non-JSON upstream body
    }
    throw new UpstreamApiError(
      detail ? `Nomba payment initiation failed: ${detail}` : 'Nomba payment initiation failed.',
      502,
      'NOMBA_INITIATE_FAILED'
    );
  }

  const data = (await resp.json()) as {
    data?: { checkoutLink?: string; orderReference?: string };
  };

  const safeCheckoutLink = extractAllowedNombaCheckoutUrl(data?.data?.checkoutLink);
  if (!safeCheckoutLink) {
    throw new UpstreamApiError('Nomba did not return a valid checkout link.', 502, 'NOMBA_LINK_MISSING');
  }

  return {
    checkoutLink: safeCheckoutLink,
    orderReference: data.data?.orderReference || orderReference,
    source: 'nomba-direct',
  };
}

export async function verifyAndSettleNombaTransaction(input: {
  orderId: number;
  orderReference: string;
}): Promise<{
  verified: boolean;
  alreadyProcessed: boolean;
  status: string;
  message: string;
}> {
  const cfg = getServerConfig();
  const cleanRef = sanitizePlainText(input.orderReference, 120);
  if (!cleanRef) {
    throw new UpstreamApiError('Missing transaction reference.', 400, 'MISSING_REFERENCE');
  }

  const idempotencyKey = `nomba:tx:${cleanRef}`;
  if (hasProcessedIdempotencyKey(idempotencyKey)) {
    return {
      verified: true,
      alreadyProcessed: true,
      status: 'processing',
      message: 'Transaction was already verified and settled.',
    };
  }

  if (!isNombaConfigured(cfg)) {
    const order = await getOrderForPaymentVerification(input.orderId);
    const status = String(order.status || 'pending').toLowerCase();
    const isPaid = status === 'processing' || status === 'completed';
    return {
      verified: isPaid,
      alreadyProcessed: isPaid,
      status,
      message: isPaid
        ? 'Payment has been confirmed in WooCommerce.'
        : 'Payment is awaiting confirmation from Nomba. Complete your transaction in the checkout window, then refresh status.',
    };
  }

  const order = await getOrderForPaymentVerification(input.orderId);
  const accessToken = await getNombaAccessToken();

  const resp = await fetchWithTimeout(
    `${cfg.nomba.apiBaseUrl}/v1/checkout/transaction?orderReference=${encodeURIComponent(cleanRef)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        accountId: cfg.nomba.accountId,
      },
    }
  );

  if (!resp.ok) {
    throw new UpstreamApiError('Unable to verify transaction with Nomba.', 502, 'NOMBA_VERIFY_FAILED');
  }

  const payload = (await resp.json()) as {
    data?: {
      transactionDetails?: {
        statusCode?: string;
        amount?: number | string;
        currency?: string;
        orderReference?: string;
      };
    };
  };

  const tx = payload?.data?.transactionDetails;
  const paidAmount = Number(tx?.amount || 0);
  const expectedAmount = Number(order.total || 0);
  const txCurrency = (tx?.currency || order.currency || 'NGN').toUpperCase();
  const orderCurrency = (order.currency || 'NGN').toUpperCase();
  const isSuccess = tx?.statusCode === '00' || tx?.statusCode?.toLowerCase() === 'success';

  if (!isSuccess) {
    return {
      verified: false,
      alreadyProcessed: false,
      status: 'failed',
      message: 'Payment has not been confirmed by Nomba.',
    };
  }

  if (Math.abs(paidAmount - expectedAmount) > 0.01 || txCurrency !== orderCurrency) {
    throw new UpstreamApiError(
      'Transaction amount or currency mismatch detected during verification.',
      400,
      'PAYMENT_MISMATCH'
    );
  }

  await markOrderAsPaid(input.orderId, cleanRef, 'Nomba Payment Gateway');
  markIdempotencyKey(idempotencyKey, { orderId: input.orderId });

  return {
    verified: true,
    alreadyProcessed: false,
    status: 'processing',
    message: 'Payment verified with Nomba and order updated in WooCommerce.',
  };
}
