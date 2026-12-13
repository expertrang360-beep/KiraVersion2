import crypto from 'crypto';
import type { Request } from 'express';
import { catalogCache } from '../cache';
import {
  assertWooConfiguredInProd,
  getServerConfig,
  isDevFixtureMode,
  isWooRestConfigured,
  isWooStoreConfigured,
} from '../config';
import { isWooRestAuthOrPermissionError, UpstreamApiError, wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizePlainText } from '../security';
import type {
  ShippingCalculationResult,
  ShippingConfiguration,
  ShippingGlobalRules,
  ShippingMethodRule,
  ShippingZoneConfig,
  WooFlexibleShippingSetup,
} from '../../src/types/commerce';
import { listProducts } from './productService';

export interface ShippingZoneSummary {
  id: number;
  name: string;
}

const DEFAULT_SHIPPING_CONFIG: ShippingConfiguration = {
  rules: {
    freeShippingEnabled: false,
    freeShippingThresholdNgn: 150000,
    handlingFeeNgn: 0,
    estimatedDispatchWindow: '24–48 business hours',
    packagingNote: 'Protective glass-safe recyclable packaging with thermal cushioning.',
    internationalNotice:
      'International parcels (DHL Express, FedEx, Cargo) exclude weekends in transit estimates; local duties may apply upon arrival.',
  },
  zones: [
    {
      id: 'woo-ng-lagos',
      name: 'Lagos State (WooCommerce)',
      countries: ['NG'],
      states: ['LA', 'Lagos'],
      methods: [
        {
          id: 'flat_rate:9',
          name: 'Flat Rate Under 2kg',
          description: 'Lagos intra-state courier delivery',
          eta: '1–3 business days',
          baseRateNgn: 5100,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-ng-southwest',
      name: 'Nigeria South-West (Oyo, Kwara, Osun, Ekiti)',
      countries: ['NG'],
      states: ['OY', 'Oyo', 'Ibadan', 'KW', 'Kwara', 'Ilorin', 'OS', 'Osun', 'EK', 'Ekiti'],
      methods: [
        {
          id: 'flat_rate:23',
          name: 'Flat Rate Under 2kg',
          description: 'Interstate South-West corridor courier',
          eta: '2–4 business days',
          baseRateNgn: 6000,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-ng-southeast-midwest',
      name: 'Nigeria South-East & Mid-West (Enugu, Edo, Delta, Anambra, Abia, Imo, Ondo)',
      countries: ['NG'],
      states: [
        'EN',
        'Enugu',
        'ED',
        'Edo',
        'Benin',
        'DE',
        'Delta',
        'Asaba',
        'AN',
        'Anambra',
        'AB',
        'Abia',
        'IM',
        'Imo',
        'ON',
        'Ondo',
      ],
      methods: [
        {
          id: 'flat_rate:5',
          name: 'Flat Rate Under 2kg',
          description: 'Interstate tracked dispatch',
          eta: '3–5 business days',
          baseRateNgn: 6500,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-ng-nationwide',
      name: 'Nigeria Abuja, Rivers, Ogun & Nationwide',
      countries: ['NG'],
      states: [
        'FC',
        'FCT',
        'Abuja',
        'RI',
        'Rivers',
        'Port Harcourt',
        'OG',
        'Ogun',
        'KN',
        'Kano',
        'KD',
        'Kaduna',
        'AK',
        'Akwa Ibom',
        'CR',
        'Cross River',
        'PL',
        'Plateau',
        'NI',
        'Niger',
      ],
      isDefault: true,
      methods: [
        {
          id: 'flat_rate:7',
          name: 'Flat Rate Under 2kg',
          description: 'Nationwide insured courier delivery',
          eta: '3–5 business days',
          baseRateNgn: 7000,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-gb-uk',
      name: 'United Kingdom',
      countries: ['GB'],
      states: [],
      methods: [
        {
          id: 'flexible_shipping_single:4',
          name: 'DHL EXPRESS (4–5 Working Days)',
          description: 'Weekend uncounted air express to UK',
          eta: '4–5 working days',
          baseRateNgn: 78200,
          freeAboveThreshold: false,
          enabled: true,
        },
        {
          id: 'flexible_shipping_single:31',
          name: 'FEDEX SHIPPING (7 Working Days)',
          description: 'Weekend uncounted tracked UK parcel',
          eta: '7 working days',
          baseRateNgn: 64000,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-na-us-ca',
      name: 'United States & Canada',
      countries: ['US', 'CA'],
      states: [],
      methods: [
        {
          id: 'flexible_shipping_single:13',
          name: 'DHL EXPRESS (4–5 Working Days)',
          description: 'Weekend not counted priority air courier',
          eta: '4–5 working days',
          baseRateNgn: 93600,
          freeAboveThreshold: false,
          enabled: true,
        },
        {
          id: 'flexible_shipping_single:34',
          name: 'FEDEX SHIPPING (7–8 Working Days)',
          description: 'Weekend uncounted tracked delivery',
          eta: '7–8 working days',
          baseRateNgn: 80000,
          freeAboveThreshold: false,
          enabled: true,
        },
        {
          id: 'flexible_shipping_single:37',
          name: 'CARGO SHIPPING $14 (10kg & Above)',
          description: 'Bulk cargo air freight (minimum 10kg)',
          eta: '15–20 working days',
          baseRateNgn: 185000,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-eu-fr-de',
      name: 'Europe (France & Germany)',
      countries: ['FR', 'DE', 'IE', 'NL'],
      states: [],
      methods: [
        {
          id: 'flexible_shipping_single:14',
          name: 'DHL / Flexible Express',
          description: 'Express European air dispatch',
          eta: '4–6 working days',
          baseRateNgn: 102225,
          freeAboveThreshold: false,
          enabled: true,
        },
        {
          id: 'flexible_shipping_single:36',
          name: 'FEDEX SHIPPING',
          description: 'Tracked European courier',
          eta: '6–8 working days',
          baseRateNgn: 85000,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
    {
      id: 'woo-ae-uae',
      name: 'United Arab Emirates (Dubai)',
      countries: ['AE'],
      states: [],
      methods: [
        {
          id: 'flexible_shipping_single:17',
          name: 'DHL EXPRESS (4–5 Working Days)',
          description: 'Weekend uncounted express delivery to UAE',
          eta: '4–5 working days',
          baseRateNgn: 113534,
          freeAboveThreshold: false,
          enabled: true,
        },
        {
          id: 'flexible_shipping_single:33',
          name: 'FEDEX SHIPPING (7–8 Working Days)',
          description: 'Weekend uncounted tracked UAE delivery',
          eta: '7–8 working days',
          baseRateNgn: 109000,
          freeAboveThreshold: false,
          enabled: true,
        },
      ],
    },
  ],
  updatedAt: new Date().toISOString(),
};

function cloneConfig(cfg: ShippingConfiguration): ShippingConfiguration {
  return JSON.parse(JSON.stringify(cfg)) as ShippingConfiguration;
}

let activeShippingConfig: ShippingConfiguration = cloneConfig(DEFAULT_SHIPPING_CONFIG);

// --- Server-Side Admin Passcode & Signed Token ---

let claimedPasscodeHash: string | null = null;

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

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

export function getAdminAuthStatus(req?: Request): {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  authenticated: boolean;
} {
  const cfg = getServerConfig();
  const mode: 'env' | 'claimed' | 'unclaimed' = cfg.adminPasscode
    ? 'env'
    : claimedPasscodeHash
      ? 'claimed'
      : 'unclaimed';
  return {
    configured: mode !== 'unclaimed',
    mode,
    authenticated: req ? verifyAdminTokenFromRequest(req) : false,
  };
}

export function signAdminToken(ttlSeconds = 60 * 60 * 8): string {
  const cfg = getServerConfig();
  const payload = {
    role: 'store-admin',
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', cfg.sessionSecret).update(`admin:${encoded}`).digest()
  );
  return `${encoded}.${sig}`;
}

export function verifyAdminTokenFromRequest(req: Request): boolean {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return false;
  const token = header.slice(7).trim();
  if (!token.includes('.')) return false;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return false;

  const cfg = getServerConfig();
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', cfg.sessionSecret).update(`admin:${encoded}`).digest()
  );
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded).toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'store-admin' || !parsed.exp) return false;
    return parsed.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function claimFirstRunAdminPasscode(passcode: string): string {
  const cfg = getServerConfig();
  if (cfg.adminPasscode) {
    throw Object.assign(
      new Error('Admin passcode is configured via environment secret. Use Unlock instead.'),
      { statusCode: 409 }
    );
  }
  if (claimedPasscodeHash) {
    throw Object.assign(
      new Error('Admin passcode has already been claimed on this server.'),
      { statusCode: 409 }
    );
  }
  const clean = sanitizePlainText(passcode, 128);
  if (clean.length < 6) {
    throw Object.assign(
      new Error('Passcode must be at least 6 characters.'),
      { statusCode: 400 }
    );
  }
  claimedPasscodeHash = hashPasscode(clean);
  return signAdminToken();
}

export function unlockWithAdminPasscode(passcode: string): string {
  const cfg = getServerConfig();
  const clean = sanitizePlainText(passcode, 128);
  if (!clean) {
    throw Object.assign(new Error('Please enter the admin passcode.'), { statusCode: 400 });
  }

  if (cfg.adminPasscode) {
    const a = crypto.createHash('sha256').update(clean).digest();
    const b = crypto.createHash('sha256').update(cfg.adminPasscode).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      throw Object.assign(new Error('Invalid admin passcode.'), { statusCode: 401 });
    }
    return signAdminToken();
  }

  if (!claimedPasscodeHash) {
    throw Object.assign(
      new Error('No admin passcode has been set yet. Create one first.'),
      { statusCode: 400 }
    );
  }

  if (!verifyPasscodeHash(clean, claimedPasscodeHash)) {
    throw Object.assign(new Error('Invalid admin passcode.'), { statusCode: 401 });
  }
  return signAdminToken();
}

// --- Shipping Configuration & Rate Calculation ---

export function getShippingConfiguration(): ShippingConfiguration {
  return cloneConfig(activeShippingConfig);
}

export function updateShippingConfiguration(input: {
  rules?: Partial<ShippingGlobalRules>;
  zones?: ShippingZoneConfig[];
}): ShippingConfiguration {
  const current = cloneConfig(activeShippingConfig);

  if (input.rules) {
    const r = input.rules;
    current.rules = {
      freeShippingEnabled:
        typeof r.freeShippingEnabled === 'boolean'
          ? r.freeShippingEnabled
          : current.rules.freeShippingEnabled,
      freeShippingThresholdNgn:
        typeof r.freeShippingThresholdNgn === 'number' && Number.isFinite(r.freeShippingThresholdNgn)
          ? Math.max(0, Math.min(5_000_000, Math.round(r.freeShippingThresholdNgn)))
          : current.rules.freeShippingThresholdNgn,
      handlingFeeNgn:
        typeof r.handlingFeeNgn === 'number' && Number.isFinite(r.handlingFeeNgn)
          ? Math.max(0, Math.min(500_000, Math.round(r.handlingFeeNgn)))
          : current.rules.handlingFeeNgn,
      estimatedDispatchWindow:
        typeof r.estimatedDispatchWindow === 'string' && sanitizePlainText(r.estimatedDispatchWindow, 80)
          ? sanitizePlainText(r.estimatedDispatchWindow, 80)
          : current.rules.estimatedDispatchWindow,
      packagingNote:
        typeof r.packagingNote === 'string'
          ? sanitizePlainText(r.packagingNote, 240)
          : current.rules.packagingNote,
      internationalNotice:
        typeof r.internationalNotice === 'string'
          ? sanitizePlainText(r.internationalNotice, 240)
          : current.rules.internationalNotice,
    };
  }

  if (Array.isArray(input.zones) && input.zones.length > 0) {
    current.zones = input.zones.slice(0, 12).map((zone, zIdx) => ({
      id: sanitizePlainText(zone.id, 60) || `zone-${zIdx + 1}`,
      name: sanitizePlainText(zone.name, 100) || `Shipping Zone ${zIdx + 1}`,
      countries: Array.isArray(zone.countries)
        ? zone.countries
            .map((c) => sanitizePlainText(c, 4).toUpperCase())
            .filter(Boolean)
            .slice(0, 30)
        : [],
      states: Array.isArray(zone.states)
        ? zone.states
            .map((s) => sanitizePlainText(s, 60))
            .filter(Boolean)
            .slice(0, 50)
        : [],
      isDefault: Boolean(zone.isDefault),
      methods: Array.isArray(zone.methods)
        ? zone.methods.slice(0, 8).map((m, mIdx) => ({
            id: sanitizePlainText(m.id, 60) || `method-${mIdx + 1}`,
            name: sanitizePlainText(m.name, 100) || 'Standard Shipping',
            description: sanitizePlainText(m.description, 200),
            eta: sanitizePlainText(m.eta, 60) || '3–5 business days',
            baseRateNgn:
              typeof m.baseRateNgn === 'number' && Number.isFinite(m.baseRateNgn)
                ? Math.max(0, Math.min(1_000_000, Math.round(m.baseRateNgn)))
                : 0,
            freeAboveThreshold: Boolean(m.freeAboveThreshold),
            enabled: typeof m.enabled === 'boolean' ? m.enabled : true,
          }))
        : [],
    }));
  }

  current.updatedAt = new Date().toISOString();
  activeShippingConfig = current;
  return cloneConfig(activeShippingConfig);
}

export function resetShippingConfiguration(): ShippingConfiguration {
  activeShippingConfig = cloneConfig({
    ...DEFAULT_SHIPPING_CONFIG,
    updatedAt: new Date().toISOString(),
  });
  return cloneConfig(activeShippingConfig);
}

export function matchShippingZone(countryCode: string, stateName = ''): ShippingZoneConfig {
  const country = sanitizePlainText(countryCode, 4).toUpperCase() || 'NG';
  const state = sanitizePlainText(stateName, 80).toLowerCase();
  const zones = activeShippingConfig.zones;

  // 1. Exact country + state match
  if (state) {
    const stateMatch = zones.find(
      (z) =>
        z.countries.includes(country) &&
        z.states.some((s) => {
          const target = s.toLowerCase();
          if (target.length <= 2) return target === state;
          return state.includes(target) || target === state;
        })
    );
    if (stateMatch) return stateMatch;
  }

  // 2. Country-level default or country match
  const countryMatch =
    zones.find((z) => z.countries.includes(country) && z.isDefault) ||
    zones.find((z) => z.countries.includes(country) && z.states.length === 0) ||
    zones.find((z) => z.countries.includes(country));
  if (countryMatch) return countryMatch;

  // 3. Global default fallback
  return zones.find((z) => z.isDefault && !z.countries.includes('NG')) || zones[zones.length - 1];
}

export function calculateShippingForAddress(input: {
  country?: string;
  state?: string;
  subtotalNgn?: number;
}): ShippingCalculationResult {
  const country = input.country || 'NG';
  const state = input.state || '';
  const subtotal = Math.max(0, Number(input.subtotalNgn || 0));
  const cfg = activeShippingConfig;
  const zone = matchShippingZone(country, state);

  const enabledMethods = zone.methods.filter((m) => m.enabled);
  const eligibleForFree =
    cfg.rules.freeShippingEnabled && enabledMethods.some((m) => m.freeAboveThreshold);
  const freeUnlocked = eligibleForFree && subtotal >= cfg.rules.freeShippingThresholdNgn;
  const amountRemaining = eligibleForFree
    ? Math.max(0, cfg.rules.freeShippingThresholdNgn - subtotal)
    : 0;

  const rates = enabledMethods.map((m) => {
    const rawCost = m.baseRateNgn > 0 ? m.baseRateNgn + cfg.rules.handlingFeeNgn : 0;
    const isFree =
      m.baseRateNgn === 0 || (cfg.rules.freeShippingEnabled && m.freeAboveThreshold && freeUnlocked);
    const finalCost = isFree ? 0 : rawCost;

    return {
      rate_id: m.id.includes(':') ? m.id : `${zone.id}:${m.id}`,
      name: m.name,
      description: m.eta ? `${m.description} (${m.eta})` : m.description,
      eta: m.eta,
      price: String(finalCost),
      originalPrice: String(rawCost),
      isFree,
    };
  });

  return {
    zoneId: zone.id,
    zoneName: zone.name,
    freeShippingEnabled: cfg.rules.freeShippingEnabled && eligibleForFree,
    freeShippingThresholdNgn: cfg.rules.freeShippingThresholdNgn,
    amountToFreeShippingNgn: amountRemaining,
    freeShippingUnlocked: freeUnlocked,
    estimatedDispatchWindow: cfg.rules.estimatedDispatchWindow,
    rates,
  };
}

export async function listShippingZones(): Promise<ShippingZoneSummary[]> {
  assertWooConfiguredInProd();
  if (isDevFixtureMode()) {
    return activeShippingConfig.zones.map((z, idx) => ({ id: idx + 1, name: z.name }));
  }

  const cached = catalogCache.get<ShippingZoneSummary[]>('shipping:zones');
  if (cached) return cached;

  try {
    const { data } = await wooRestRequest<Array<{ id: number; name: string }>>('shipping/zones');
    const zones = data.map((z) => ({ id: z.id, name: z.name }));
    catalogCache.set('shipping:zones', zones, 1000 * 60 * 10);
    return zones;
  } catch {
    return activeShippingConfig.zones.map((z, idx) => ({ id: idx + 1, name: z.name }));
  }
}

interface WooRestZoneRaw {
  id: number;
  name: string;
  order?: number;
}

interface WooRestLocationRaw {
  code: string;
  type: 'country' | 'state' | 'continent' | 'postcode';
}

interface WooRestMethodRaw {
  id: number;
  instance_id: number;
  title: string;
  enabled: boolean;
  method_id: string;
  method_title?: string;
  method_description?: string;
  settings?: {
    cost?: { value?: string };
    min_amount?: { value?: string };
    requires?: { value?: string };
  };
}

interface StoreApiCartShippingProbeRaw {
  items: Array<{ key: string }>;
  shipping_rates?: Array<{
    shipping_rates?: Array<{
      rate_id: string;
      name: string;
      description?: string;
      price: string;
      delivery_time?: string;
    }>;
  }>;
  totals?: {
    currency_minor_unit?: number;
  };
}

const STORE_API_PROBE_PROFILES: Array<{
  zoneId: string;
  zoneName: string;
  country: string;
  states: string[];
  probeState: string;
  probeCity: string;
  probePostcode: string;
  etaFallback: string;
  isDefault?: boolean;
}> = [
  {
    zoneId: 'woo-ng-lagos',
    zoneName: 'Lagos State (WooCommerce)',
    country: 'NG',
    states: ['LA', 'Lagos'],
    probeState: 'LA',
    probeCity: 'Lagos',
    probePostcode: '101233',
    etaFallback: '1–3 business days',
  },
  {
    zoneId: 'woo-ng-southwest',
    zoneName: 'Nigeria South-West (Oyo, Kwara, Osun, Ekiti)',
    country: 'NG',
    states: ['OY', 'Oyo', 'Ibadan', 'KW', 'Kwara', 'Ilorin', 'OS', 'Osun', 'EK', 'Ekiti'],
    probeState: 'OY',
    probeCity: 'Ibadan',
    probePostcode: '200211',
    etaFallback: '2–4 business days',
  },
  {
    zoneId: 'woo-ng-southeast-midwest',
    zoneName: 'Nigeria South-East & Mid-West (Enugu, Edo, Delta, Anambra, Abia, Imo, Ondo)',
    country: 'NG',
    states: [
      'EN',
      'Enugu',
      'ED',
      'Edo',
      'Benin',
      'DE',
      'Delta',
      'Asaba',
      'AN',
      'Anambra',
      'AB',
      'Abia',
      'IM',
      'Imo',
      'ON',
      'Ondo',
    ],
    probeState: 'EN',
    probeCity: 'Enugu',
    probePostcode: '400102',
    etaFallback: '3–5 business days',
  },
  {
    zoneId: 'woo-ng-nationwide',
    zoneName: 'Nigeria Abuja, Rivers, Ogun & Nationwide',
    country: 'NG',
    states: [
      'FC',
      'FCT',
      'Abuja',
      'RI',
      'Rivers',
      'Port Harcourt',
      'OG',
      'Ogun',
      'KN',
      'Kano',
      'KD',
      'Kaduna',
      'AK',
      'Akwa Ibom',
      'CR',
      'Cross River',
      'PL',
      'Plateau',
      'NI',
      'Niger',
    ],
    probeState: 'FC',
    probeCity: 'Abuja',
    probePostcode: '900108',
    etaFallback: '3–5 business days',
    isDefault: true,
  },
  {
    zoneId: 'woo-gb-uk',
    zoneName: 'United Kingdom',
    country: 'GB',
    states: [],
    probeState: '',
    probeCity: 'London',
    probePostcode: 'SW1A 1AA',
    etaFallback: '4–7 working days',
  },
  {
    zoneId: 'woo-na-us-ca',
    zoneName: 'United States & Canada',
    country: 'US',
    states: [],
    probeState: 'NY',
    probeCity: 'New York',
    probePostcode: '10001',
    etaFallback: '4–8 working days',
  },
  {
    zoneId: 'woo-eu-fr-de',
    zoneName: 'Europe (France & Germany)',
    country: 'FR',
    states: [],
    probeState: '',
    probeCity: 'Paris',
    probePostcode: '75001',
    etaFallback: '4–8 working days',
  },
  {
    zoneId: 'woo-ae-uae',
    zoneName: 'United Arab Emirates (Dubai)',
    country: 'AE',
    states: [],
    probeState: '',
    probeCity: 'Dubai',
    probePostcode: '00000',
    etaFallback: '4–8 working days',
  },
];

export interface WooShippingImportResult {
  source: 'woocommerce-rest-api' | 'woocommerce-store-api';
  zonesImported: number;
  methodsImported: number;
  configuration: ShippingConfiguration;
}

export async function importWooCommerceShippingConfiguration(): Promise<WooShippingImportResult> {
  if (!isWooStoreConfigured()) {
    throw new UpstreamApiError(
      'WooCommerce store URL is not configured.',
      503,
      'WOOCOMMERCE_NOT_CONFIGURED'
    );
  }

  // Path A: Full WooCommerce REST API shipping zones + locations + methods
  if (isWooRestConfigured()) {
    const { data: rawZones } = await wooRestRequest<WooRestZoneRaw[]>('shipping/zones');
    const orderedZones = [...rawZones].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    let freeShippingEnabled = activePaymentOrRulesFreeFlag();
    let freeShippingThresholdNgn = activeShippingConfig.rules.freeShippingThresholdNgn;
    const importedZones: ShippingZoneConfig[] = [];
    let totalMethods = 0;

    for (const wz of orderedZones) {
      const [{ data: locations }, { data: methods }] = await Promise.all([
        wz.id === 0
          ? Promise.resolve({ data: [] as WooRestLocationRaw[] })
          : wooRestRequest<WooRestLocationRaw[]>(`shipping/zones/${wz.id}/locations`),
        wooRestRequest<WooRestMethodRaw[]>(`shipping/zones/${wz.id}/methods`),
      ]);

      if (!methods.length) continue;

      const countriesSet = new Set<string>();
      const statesSet = new Set<string>();
      for (const loc of locations) {
        if (loc.type === 'country') {
          countriesSet.add(loc.code.toUpperCase());
        } else if (loc.type === 'state') {
          const [countryPart, statePart] = loc.code.split(':');
          if (countryPart) countriesSet.add(countryPart.toUpperCase());
          if (statePart) statesSet.add(statePart.toUpperCase());
        }
      }

      const mappedMethods: ShippingMethodRule[] = [];
      for (const m of methods) {
        const isFreeMethod = m.method_id === 'free_shipping';
        const minAmount = Number(m.settings?.min_amount?.value || 0);
        const costRaw = m.settings?.cost?.value || '0';
        const costNum = Number(String(costRaw).replace(/[^0-9.]/g, '')) || 0;

        if (isFreeMethod && m.enabled && minAmount > 0) {
          freeShippingEnabled = true;
          freeShippingThresholdNgn = Math.round(minAmount);
        }

        mappedMethods.push({
          id: `${m.method_id}:${m.instance_id || m.id}`,
          name: sanitizePlainText(m.title || m.method_title || 'Shipping', 100),
          description: sanitizePlainText(
            (m.method_description || m.method_title || 'WooCommerce shipping rate').replace(
              /<[^>]+>/g,
              ' '
            ),
            200
          ),
          eta: isFreeMethod ? 'Standard courier window' : '2–5 business days',
          baseRateNgn: isFreeMethod ? 0 : Math.round(costNum),
          freeAboveThreshold: isFreeMethod,
          enabled: Boolean(m.enabled),
        });
      }

      totalMethods += mappedMethods.length;
      importedZones.push({
        id: `woo-zone-${wz.id}`,
        name: sanitizePlainText(wz.name || (wz.id === 0 ? 'Rest of World' : `Zone ${wz.id}`), 100),
        countries: Array.from(countriesSet),
        states: Array.from(statesSet),
        isDefault: wz.id === 0,
        methods: mappedMethods,
      });
    }

    if (importedZones.length === 0) {
      throw new UpstreamApiError(
        'No shipping zones or methods were returned by WooCommerce REST API.',
        404,
        'NO_WOO_SHIPPING_ZONES'
      );
    }

    const updated = updateShippingConfiguration({
      rules: {
        ...activeShippingConfig.rules,
        freeShippingEnabled,
        freeShippingThresholdNgn,
      },
      zones: importedZones,
    });
    catalogCache.invalidatePrefix('shipping:');

    return {
      source: 'woocommerce-rest-api',
      zonesImported: importedZones.length,
      methodsImported: totalMethods,
      configuration: updated,
    };
  }

  // Path B: Live WooCommerce Store API destination probe (gentle single-cart sequential probe)
  const catalog = await listProducts({ perPage: 4 });
  const sampleProduct =
    catalog.products.find((p) => p.stock_status === 'instock' && p.type === 'simple') ||
    catalog.products.find((p) => p.stock_status === 'instock') ||
    catalog.products[0];

  if (!sampleProduct) {
    throw new UpstreamApiError(
      'Unable to probe live WooCommerce shipping rates because no in-stock catalog item was found.',
      400,
      'NO_PROBE_PRODUCT'
    );
  }

  const probeTargetId =
    sampleProduct.type === 'variable' && sampleProduct.variations[0]
      ? sampleProduct.variations[0].id
      : sampleProduct.id;

  const initCart = await wooStoreApiRequest<StoreApiCartShippingProbeRaw>('cart', {
    timeoutMs: 15000,
  });
  let probeToken = initCart.cartToken || undefined;
  let probeNonce = initCart.nonce || undefined;

  const addRes = await wooStoreApiRequest<StoreApiCartShippingProbeRaw>('cart/add-item', {
    method: 'POST',
    cartToken: probeToken,
    nonce: probeNonce,
    body: { id: probeTargetId, quantity: 1 },
    timeoutMs: 15000,
  });

  probeToken = addRes.cartToken || probeToken;
  probeNonce = addRes.nonce || probeNonce;

  const importedZones: ShippingZoneConfig[] = [];
  let totalMethods = 0;

  try {
    for (const profile of STORE_API_PROBE_PROFILES) {
      try {
        const custRes = await wooStoreApiRequest<StoreApiCartShippingProbeRaw>(
          'cart/update-customer',
          {
            method: 'POST',
            cartToken: probeToken,
            nonce: probeNonce,
            timeoutMs: 15000,
            body: {
              billing_address: {
                country: profile.country,
                state: profile.probeState,
                city: profile.probeCity,
                postcode: profile.probePostcode,
              },
              shipping_address: {
                country: profile.country,
                state: profile.probeState,
                city: profile.probeCity,
                postcode: profile.probePostcode,
              },
            },
          }
        );

        probeToken = custRes.cartToken || probeToken;
        probeNonce = custRes.nonce || probeNonce;

        const minor = Number(custRes.data.totals?.currency_minor_unit ?? 2);
        const rawRates = (custRes.data.shipping_rates || []).flatMap(
          (pkg) => pkg.shipping_rates || []
        );
        if (!rawRates.length) continue;

        const methods: ShippingMethodRule[] = rawRates.map((rate) => {
          const numeric = Number(rate.price || 0);
          const majorCost =
            minor > 0 ? Math.round(numeric / Math.pow(10, minor)) : Math.round(numeric);
          return {
            id: sanitizePlainText(rate.rate_id, 60),
            name: sanitizePlainText(rate.name, 100),
            description: sanitizePlainText(
              rate.description || `${profile.zoneName} (${rate.rate_id})`,
              200
            ),
            eta: sanitizePlainText(rate.delivery_time || profile.etaFallback, 60),
            baseRateNgn: Math.max(0, majorCost),
            freeAboveThreshold: false,
            enabled: true,
          };
        });

        totalMethods += methods.length;
        const countries =
          profile.zoneId === 'woo-na-us-ca'
            ? ['US', 'CA']
            : profile.zoneId === 'woo-eu-fr-de'
              ? ['FR', 'DE', 'IE', 'NL']
              : [profile.country];

        importedZones.push({
          id: profile.zoneId,
          name: profile.zoneName,
          countries,
          states: profile.states,
          isDefault: profile.isDefault,
          methods,
        });

        await new Promise((resolve) => setTimeout(resolve, 250));
      } catch {
        // Skip individual destination timeout/error so remaining zones still import
      }
    }
  } finally {
    for (const item of addRes.data.items || []) {
      await wooStoreApiRequest('cart/remove-item', {
        method: 'POST',
        cartToken: probeToken,
        nonce: probeNonce,
        timeoutMs: 10000,
        body: { key: item.key },
      }).catch(() => null);
    }
  }

  if (importedZones.length === 0) {
    throw new UpstreamApiError(
      'WooCommerce Store API did not return shipping rates for the probe destinations.',
      502,
      'WOO_SHIPPING_IMPORT_EMPTY'
    );
  }

  const updated = updateShippingConfiguration({
    rules: {
      ...activeShippingConfig.rules,
      freeShippingEnabled: false,
    },
    zones: importedZones,
  });
  catalogCache.invalidatePrefix('shipping:');

  return {
    source: 'woocommerce-store-api',
    zonesImported: importedZones.length,
    methodsImported: totalMethods,
    configuration: updated,
  };
}

function activePaymentOrRulesFreeFlag(): boolean {
  return activeShippingConfig.rules.freeShippingEnabled;
}

interface WooSystemStatusRaw {
  settings?: {
    weight_unit?: string;
    dimension_unit?: string;
  };
  active_plugins?: Array<{
    plugin?: string;
    name?: string;
    version?: string;
  }>;
}

interface WooShippingClassRaw {
  id: number;
  name: string;
  slug: string;
  count?: number;
}

interface WooRestMethodDetailRaw extends WooRestMethodRaw {
  settings?: WooRestMethodRaw['settings'] & {
    method_rules?: { value?: unknown };
    method_calculation_method?: { value?: string };
    cart_calculation?: { value?: string };
  };
}

function parseFlexibleShippingRulesMeta(method: WooRestMethodDetailRaw): {
  hasRules: boolean;
  rulesCount?: number;
  calculationMethod?: string;
} {
  const calc =
    method.settings?.method_calculation_method?.value ||
    method.settings?.cart_calculation?.value;
  const rawRules = method.settings?.method_rules?.value;
  let rulesCount: number | undefined;
  if (Array.isArray(rawRules)) {
    rulesCount = rawRules.length;
  } else if (typeof rawRules === 'string' && rawRules.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(rawRules);
      if (Array.isArray(parsed)) rulesCount = parsed.length;
    } catch {
      // ignore unparseable rule string
    }
  }
  return {
    hasRules: Boolean(
      method.method_id.includes('flexible_shipping') || (rulesCount !== undefined && rulesCount > 0)
    ),
    ...(rulesCount !== undefined ? { rulesCount } : {}),
    ...(calc ? { calculationMethod: sanitizePlainText(String(calc), 40) } : {}),
  };
}

export async function inspectWooCommerceShippingSetup(): Promise<WooFlexibleShippingSetup> {
  assertWooConfiguredInProd();

  if (isDevFixtureMode() || !isWooStoreConfigured()) {
    return {
      pluginDetected: false,
      weightUnit: 'kg',
      dimensionUnit: 'cm',
      shippingClasses: [],
      zones: activeShippingConfig.zones.map((z, idx) => ({
        id: idx + 1,
        name: z.name,
        locations: [
          ...z.countries.map((code) => ({ code, type: 'country' })),
          ...z.states.map((code) => ({ code, type: 'state' })),
        ],
        methods: z.methods.map((m, mIdx) => ({
          id: mIdx + 1,
          instance_id: mIdx + 1,
          title: m.name,
          method_id: m.id.split(':')[0] || m.id,
          enabled: m.enabled,
          hasRules: m.id.includes('flexible_shipping'),
        })),
      })),
    };
  }

  const cached = catalogCache.get<WooFlexibleShippingSetup>('shipping:woo-setup');
  if (cached) return cached;

  if (!isWooRestConfigured()) {
    return {
      pluginDetected: true,
      pluginName: 'Flexible Shipping (Store API active)',
      weightUnit: 'kg',
      dimensionUnit: 'cm',
      shippingClasses: [],
      zones: [],
    };
  }

  let systemStatusRes: { data: WooSystemStatusRaw } | null = null;
  let classesRes: { data: WooShippingClassRaw[] } = { data: [] };
  let zonesRes: { data: WooRestZoneRaw[] };
  try {
    const results = await Promise.all([
      wooRestRequest<WooSystemStatusRaw>('system_status').catch(() => null),
      wooRestRequest<WooShippingClassRaw[]>('products/shipping_classes?per_page=100').catch(() => ({
        data: [] as WooShippingClassRaw[],
      })),
      wooRestRequest<WooRestZoneRaw[]>('shipping/zones'),
    ]);
    systemStatusRes = results[0];
    classesRes = results[1];
    zonesRes = results[2];
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err)) {
      return {
        pluginDetected: true,
        pluginName: 'Flexible Shipping (Store API active)',
        weightUnit: 'kg',
        dimensionUnit: 'cm',
        shippingClasses: [],
        zones: activeShippingConfig.zones.map((z, idx) => ({
          id: idx + 1,
          name: z.name,
          locations: [
            ...z.countries.map((code) => ({ code, type: 'country' })),
            ...z.states.map((code) => ({ code, type: 'state' })),
          ],
          methods: z.methods.map((m, mIdx) => ({
            id: mIdx + 1,
            instance_id: mIdx + 1,
            title: m.name,
            method_id: m.id.split(':')[0] || m.id,
            enabled: m.enabled,
            hasRules: m.id.includes('flexible_shipping'),
          })),
        })),
      };
    }
    throw err;
  }

  const orderedZones = [...(zonesRes.data || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const zones: WooFlexibleShippingSetup['zones'] = [];
  let hasFlexibleMethod = false;

  for (const wz of orderedZones) {
    const [{ data: locations }, { data: methods }] = await Promise.all([
      wz.id === 0
        ? Promise.resolve({ data: [] as WooRestLocationRaw[] })
        : wooRestRequest<WooRestLocationRaw[]>(`shipping/zones/${wz.id}/locations`).catch(() => ({
            data: [] as WooRestLocationRaw[],
          })),
      wooRestRequest<WooRestMethodDetailRaw[]>(`shipping/zones/${wz.id}/methods`).catch(() => ({
        data: [] as WooRestMethodDetailRaw[],
      })),
    ]);

    const mappedMethods = (methods || []).map((m) => {
      if (m.method_id.includes('flexible_shipping')) hasFlexibleMethod = true;
      const meta = parseFlexibleShippingRulesMeta(m);
      return {
        id: Number(m.id),
        instance_id: Number(m.instance_id || m.id),
        title: sanitizePlainText(m.title || m.method_title || 'Shipping', 120),
        method_id: sanitizePlainText(m.method_id, 80),
        method_title: m.method_title ? sanitizePlainText(m.method_title, 120) : undefined,
        enabled: Boolean(m.enabled),
        hasRules: meta.hasRules,
        ...(meta.rulesCount !== undefined ? { rulesCount: meta.rulesCount } : {}),
        ...(meta.calculationMethod ? { calculationMethod: meta.calculationMethod } : {}),
      };
    });

    zones.push({
      id: Number(wz.id),
      name: sanitizePlainText(wz.name || (wz.id === 0 ? 'Rest of the World' : `Zone ${wz.id}`), 120),
      locations: (locations || []).map((loc) => ({
        code: sanitizePlainText(loc.code, 40),
        type: sanitizePlainText(loc.type, 20),
      })),
      methods: mappedMethods,
    });
  }

  const activePlugins = systemStatusRes?.data?.active_plugins || [];
  const fsProPlugin = activePlugins.find((p) =>
    `${p.plugin || ''} ${p.name || ''}`.toLowerCase().includes('flexible-shipping-pro') ||
    (p.name || '').toLowerCase().includes('flexible shipping pro')
  );
  const fsFreePlugin = activePlugins.find(
    (p) =>
      `${p.plugin || ''} ${p.name || ''}`.toLowerCase().includes('flexible-shipping') ||
      (p.name || '').toLowerCase().includes('flexible shipping')
  );
  const detectedPlugin = fsProPlugin || fsFreePlugin;

  const setup: WooFlexibleShippingSetup = {
    pluginDetected: Boolean(detectedPlugin || hasFlexibleMethod),
    pluginName: detectedPlugin?.name
      ? sanitizePlainText(detectedPlugin.name, 100)
      : hasFlexibleMethod
        ? 'Flexible Shipping (WooCommerce)'
        : undefined,
    pluginVersion: detectedPlugin?.version ? sanitizePlainText(detectedPlugin.version, 30) : undefined,
    isPro: Boolean(fsProPlugin),
    weightUnit: systemStatusRes?.data?.settings?.weight_unit
      ? sanitizePlainText(systemStatusRes.data.settings.weight_unit, 16)
      : 'kg',
    dimensionUnit: systemStatusRes?.data?.settings?.dimension_unit
      ? sanitizePlainText(systemStatusRes.data.settings.dimension_unit, 16)
      : 'cm',
    shippingClasses: (classesRes.data || []).map((c) => ({
      id: Number(c.id),
      name: sanitizePlainText(c.name, 100),
      slug: sanitizePlainText(c.slug, 100),
      count: Number(c.count || 0),
    })),
    zones,
  };

  catalogCache.set('shipping:woo-setup', setup, 1000 * 60 * 5);
  return setup;
}
