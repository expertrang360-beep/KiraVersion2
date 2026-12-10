import crypto from 'crypto';
import { catalogCache } from '../cache';
import { getServerConfig, isNombaConfigured, isWooRestConfigured } from '../config';
import { fetchWithTimeout, UpstreamApiError, wooRestRequest } from '../httpClient';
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
  };
}

const DEFAULT_PAYMENT_CONFIG: PaymentConfiguration = {
  methods: [
    {
      id: 'nomba',
      type: 'online-gateway',
      title: 'Nomba Checkout (Cards, Bank Transfer & USSD)',
      description:
        'Pay instantly online with debit cards, local bank transfer, or USSD via Nomba.',
      instructions:
        'You will be redirected to Nomba Checkout to complete payment securely. Settlement is processed in NGN.',
      enabled: true,
      isDefault: true,
      sortOrder: 1,
      supportedCurrencies: ['NGN'],
    },
    {
      id: 'bank_transfer',
      type: 'bank_transfer',
      title: 'Direct Bank Transfer',
      description:
        'Transfer directly into our corporate bank account using your Order Number as payment reference.',
      instructions:
        'Make a direct transfer for the exact order total and include your Order Number in the transfer narration. Dispatch begins once funds clear.',
      enabled: true,
      isDefault: false,
      sortOrder: 2,
      supportedCurrencies: ['NGN', 'USD', 'GBP'],
      bankAccounts: [
        {
          id: 'acct-ngn-primary',
          bankName: 'Zenith Bank PLC',
          accountName: 'Kira Secret Skincare Ltd',
          accountNumber: '1220489120',
          currency: 'NGN',
          routingOrSwift: '',
        },
      ],
    },
    {
      id: 'western_union',
      type: 'western_union',
      title: 'Western Union',
      description:
        'International and diaspora money transfer via Western Union agent locations or online.',
      instructions:
        'Send the order amount to the receiver details provided after checkout, then share your 10-digit MTCN and Order Number with our concierge team for confirmation.',
      enabled: true,
      isDefault: false,
      sortOrder: 3,
      supportedCurrencies: ['USD', 'GBP', 'EUR', 'CAD'],
      remittanceDetails: {
        receiverName: 'Kira Secret Skincare Fulfillment',
        receiverCity: 'Lagos',
        receiverCountry: 'Nigeria',
        payoutCurrency: 'USD',
        mtcnInstruction:
          'Email or WhatsApp your 10-digit MTCN, sender full name, and Order Number to customer care once sent.',
      },
    },
  ],
  updatedAt: new Date().toISOString(),
};

function clonePaymentConfig(cfg: PaymentConfiguration): PaymentConfiguration {
  return JSON.parse(JSON.stringify(cfg)) as PaymentConfiguration;
}

let activePaymentConfig: PaymentConfiguration = clonePaymentConfig(DEFAULT_PAYMENT_CONFIG);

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
          .filter(Boolean)
          .slice(0, 10)
      : ['NGN'];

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

  activePaymentConfig = {
    methods: sanitizedMethods,
    updatedAt: new Date().toISOString(),
  };

  catalogCache.invalidatePrefix('payment:');
  return clonePaymentConfig(activePaymentConfig);
}

export function resetPaymentConfiguration(): PaymentConfiguration {
  activePaymentConfig = clonePaymentConfig({
    ...DEFAULT_PAYMENT_CONFIG,
    updatedAt: new Date().toISOString(),
  });
  catalogCache.invalidatePrefix('payment:');
  return clonePaymentConfig(activePaymentConfig);
}

export function getConfiguredPaymentMethod(methodId: string): PaymentMethodConfig | null {
  const clean = sanitizePlainText(methodId, 60).toLowerCase();
  return (
    activePaymentConfig.methods.find((m) => m.enabled && m.id.toLowerCase() === clean) || null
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

function mapAdminMethodToGateway(method: PaymentMethodConfig, nombaReady: boolean): PaymentGatewayInfo {
  const isNomba = method.type === 'online-gateway' || method.id.toLowerCase().includes('nomba');
  return {
    id: method.id,
    type: method.type,
    title: method.title,
    description: method.description,
    instructions: method.instructions,
    enabled: method.enabled,
    isDefault: Boolean(method.isDefault),
    supportsStoreApi: false,
    requiresServerBridge: isNomba,
    configured: isNomba ? nombaReady : true,
    supportedCurrencies: method.supportedCurrencies,
    bankAccounts: method.bankAccounts,
    remittanceDetails: method.remittanceDetails,
    configurationNotes:
      isNomba && !nombaReady
        ? 'Nomba API keys await server configuration. Choose Direct Bank Transfer or Western Union if paying manually.'
        : undefined,
  };
}

export async function inspectPaymentGateways(): Promise<PaymentGatewayInfo[]> {
  const cfg = getServerConfig();
  const nombaReady = isNombaConfigured(cfg);

  const configuredMethods = [...activePaymentConfig.methods].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );

  if (!isWooRestConfigured(cfg)) {
    return configuredMethods
      .filter((m) => m.enabled)
      .map((m) => mapAdminMethodToGateway(m, nombaReady));
  }

  const cached = catalogCache.get<PaymentGatewayInfo[]>('payment:gateways');
  if (cached) return cached;

  const { data } = await wooRestRequest<WooGatewayRaw[]>('payment_gateways');
  const wooEnabled = data.filter((g) => g.enabled);

  const byId = new Map<string, PaymentGatewayInfo>();

  // Start with admin-configured methods so custom titles/instructions/bank accounts/Western Union apply cleanly
  for (const m of configuredMethods) {
    if (m.enabled) {
      byId.set(m.id.toLowerCase(), mapAdminMethodToGateway(m, nombaReady));
    }
  }

  // Merge live WooCommerce gateways unless explicitly disabled in admin configuration
  for (const g of wooEnabled) {
    const key = g.id.toLowerCase();
    const adminOverride = configuredMethods.find((m) => m.id.toLowerCase() === key);
    if (adminOverride && !adminOverride.enabled) {
      continue;
    }
    if (!byId.has(key)) {
      const isNomba = key.includes('nomba');
      const supportsBlocks = Boolean(g.method_supports?.includes('woocommerce_blocks'));
      const rawDesc = g.settings?.instructions?.value || g.description || '';
      byId.set(key, {
        id: g.id,
        type: isNomba ? 'online-gateway' : key === 'bacs' ? 'bank_transfer' : 'custom',
        title: decodeEntities(sanitizePlainText(g.title, 160)),
        description: decodeEntities(sanitizePlainText(rawDesc.replace(/<[^>]+>/g, ' '), 1200)),
        enabled: g.enabled,
        supportsStoreApi: supportsBlocks,
        requiresServerBridge: isNomba && !supportsBlocks,
        configured: isNomba ? nombaReady || supportsBlocks : true,
        configurationNotes:
          isNomba && !supportsBlocks && !nombaReady
            ? 'Online card payment via Nomba awaits server API keys, or choose Direct Bank Transfer or Western Union to complete your order now.'
            : undefined,
      });
    }
  }

  const mapped = Array.from(byId.values());
  catalogCache.set('payment:gateways', mapped, 1000 * 60 * 5);
  return mapped;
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

export async function initiateNombaPayment(input: {
  orderId: number;
  customerEmail: string;
  callbackUrl: string;
}): Promise<{
  checkoutLink: string;
  orderReference: string;
}> {
  const cfg = getServerConfig();
  if (!isNombaConfigured(cfg)) {
    throw new UpstreamApiError(
      'Nomba payment credentials are not configured yet. Configure NOMBA_CLIENT_ID, NOMBA_SECRET_KEY, and NOMBA_ACCOUNT_ID to initiate live checkout.',
      503,
      'NOMBA_NOT_CONFIGURED'
    );
  }

  const order = await getOrderForPaymentVerification(input.orderId);
  const amount = Number(order.total);
  const currency = order.currency || 'NGN';
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new UpstreamApiError('Invalid order amount for payment.', 400, 'INVALID_AMOUNT');
  }

  const orderReference = `KIRA-${input.orderId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const accessToken = await getNombaAccessToken();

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
        currency,
      },
      tokenizeCard: false,
    }),
  });

  if (!resp.ok) {
    throw new UpstreamApiError('Nomba payment initiation failed.', 502, 'NOMBA_INITIATE_FAILED');
  }

  const data = (await resp.json()) as {
    data?: { checkoutLink?: string; orderReference?: string };
  };

  if (!data?.data?.checkoutLink) {
    throw new UpstreamApiError('Nomba did not return a checkout link.', 502, 'NOMBA_LINK_MISSING');
  }

  return {
    checkoutLink: data.data.checkoutLink,
    orderReference: data.data.orderReference || orderReference,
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
    throw new UpstreamApiError(
      'Nomba verification cannot run until NOMBA_CLIENT_ID, NOMBA_SECRET_KEY, and NOMBA_ACCOUNT_ID are configured.',
      503,
      'NOMBA_NOT_CONFIGURED'
    );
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
  const txCurrency = (tx?.currency || 'NGN').toUpperCase();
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
