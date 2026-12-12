import crypto from 'crypto';
import fs from 'fs';
import { assertWooConfiguredInProd, DEFAULT_WOO_BACKEND_URL, getServerConfig, isDevFixtureMode, isWooRestConfigured } from '../config';
import { devCustomerStore } from '../devFixtures';
import { fetchWithTimeout, UpstreamApiError, wooRestRequest } from '../httpClient';
import { sanitizeEmail, sanitizePlainText, signSessionToken } from '../security';
import type {
  CustomerAddress,
  CustomerProfile,
  PaymentTokenCapabilities,
  SavedPaymentMethod,
} from '../../src/types/commerce';
import { inspectPaymentTokenCapabilities } from './paymentService';

interface WooRawCustomer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  username: string;
  billing: CustomerAddress;
  shipping: CustomerAddress;
  orders_count?: number;
  meta_data?: Array<{ id?: number; key: string; value: unknown }>;
}

interface WooRawPaymentToken {
  id: number;
  gateway_id: string;
  type: string;
  token?: string;
  is_default?: boolean;
  last4?: string;
  card_type?: string;
  expiry_month?: string;
  expiry_year?: string;
}

const NIGERIAN_STATES = new Set([
  'AB', 'AD', 'AK', 'AN', 'BA', 'BE', 'BO', 'BY', 'CR', 'DE', 'EB', 'ED', 'EK', 'EN', 'FC',
  'GO', 'IM', 'JI', 'KD', 'KE', 'KN', 'KO', 'KT', 'KW', 'LA', 'NA', 'NI', 'OG', 'ON', 'OS',
  'OY', 'PL', 'RI', 'SO', 'TA', 'YO', 'ZA',
  'ABIA', 'ADAMAWA', 'AKWA IBOM', 'ANAMBRA', 'BAUCHI', 'BAYELSA', 'BENUE', 'BORNO',
  'CROSS RIVER', 'DELTA', 'EBONYI', 'EDO', 'EKITI', 'ENUGU', 'ABUJA', 'FCT', 'FCT ABUJA',
  'FEDERAL CAPITAL TERRITORY', 'GOMBE', 'IMO', 'JIGAWA', 'KADUNA', 'KANO', 'KATSINA',
  'KEBBI', 'KOGI', 'KWARA', 'LAGOS', 'NASARAWA', 'NIGER', 'OGUN', 'ONDO', 'OSUN', 'OYO',
  'PLATEAU', 'RIVERS', 'SOKOTO', 'TARABA', 'YOBE', 'ZAMFARA',
]);

function hashDevPassword(password: string, salt = crypto.randomBytes(16).toString('hex')): string {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyDevPassword(password: string, storedHash: string): boolean {
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function mapWooCustomer(raw: WooRawCustomer): CustomerProfile {
  const displayMeta = raw.meta_data?.find((m) => m.key === '_kira_display_name')?.value;
  const firstName = sanitizePlainText(raw.first_name, 80);
  const lastName = sanitizePlainText(raw.last_name, 80);
  const fallbackDisplay = [firstName, lastName].filter(Boolean).join(' ') || sanitizePlainText(raw.username, 80);
  return {
    id: raw.id,
    email: raw.email,
    first_name: firstName,
    last_name: lastName,
    display_name: typeof displayMeta === 'string' && displayMeta.trim()
      ? sanitizePlainText(displayMeta, 120)
      : fallbackDisplay,
    username: sanitizePlainText(raw.username, 80),
    billing: {
      first_name: sanitizePlainText(raw.billing?.first_name || firstName, 80),
      last_name: sanitizePlainText(raw.billing?.last_name || lastName, 80),
      company: sanitizePlainText(raw.billing?.company || '', 100),
      address_1: sanitizePlainText(raw.billing?.address_1 || '', 200),
      address_2: sanitizePlainText(raw.billing?.address_2 || '', 200),
      city: sanitizePlainText(raw.billing?.city || '', 100),
      state: sanitizePlainText(raw.billing?.state || '', 100),
      postcode: sanitizePlainText(raw.billing?.postcode || '', 30),
      country: sanitizePlainText(raw.billing?.country || 'NG', 10),
      email: raw.billing?.email || raw.email,
      phone: sanitizePlainText(raw.billing?.phone || '', 40),
    },
    shipping: {
      first_name: sanitizePlainText(raw.shipping?.first_name || firstName, 80),
      last_name: sanitizePlainText(raw.shipping?.last_name || lastName, 80),
      company: sanitizePlainText(raw.shipping?.company || '', 100),
      address_1: sanitizePlainText(raw.shipping?.address_1 || '', 200),
      address_2: sanitizePlainText(raw.shipping?.address_2 || '', 200),
      city: sanitizePlainText(raw.shipping?.city || '', 100),
      state: sanitizePlainText(raw.shipping?.state || '', 100),
      postcode: sanitizePlainText(raw.shipping?.postcode || '', 30),
      country: sanitizePlainText(raw.shipping?.country || 'NG', 10),
    },
    orders_count: raw.orders_count,
  };
}

let wpJwtEndpointUnavailable = false;

function buildCookieHeaderFromSetCookies(setCookies: string[], extraPairs: string[] = []): string {
  const jar = new Map<string, string>();
  for (const pair of extraPairs) {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      jar.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
    }
  }
  for (const raw of setCookies) {
    const firstSegment = raw.split(';')[0] || '';
    const eqIdx = firstSegment.indexOf('=');
    if (eqIdx > 0) {
      const name = firstSegment.slice(0, eqIdx).trim();
      const value = firstSegment.slice(eqIdx + 1).trim();
      if (name && value && value.toLowerCase() !== 'deleted') {
        jar.set(name, value);
      }
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function isWordPressLoginHtml(html: string): boolean {
  return /id=["']?(?:loginform|lostpasswordform|user_login|wp-submit)["']?|name=["']?(?:log|user_login|wp-submit)["']?|wp-login\.php/i.test(
    html
  );
}

export const remoteCustomerCache = new Map<number, CustomerProfile>();

interface RemoteWordPressUser {
  id: number;
  name: string;
  slug: string;
  email?: string;
}

interface VerificationResult {
  authenticated: boolean;
  resolvedEmail?: string;
  remoteUser?: RemoteWordPressUser;
}

async function verifyLiveWordPressPassword(
  identifierOrCandidates: string | string[],
  password: string
): Promise<VerificationResult> {
  const cfg = getServerConfig();
  const backendUrl = cfg.woo.storeUrl || DEFAULT_WOO_BACKEND_URL;
  if (!backendUrl || !password) {
    return { authenticated: false };
  }

  const rawList = Array.isArray(identifierOrCandidates)
    ? identifierOrCandidates
    : [identifierOrCandidates];
  const candidates = Array.from(
    new Set(rawList.map((c) => (c || '').trim()).filter(Boolean))
  );
  if (!candidates.length) {
    return { authenticated: false };
  }

  // 1. Direct WooCommerce My-Account Login (${backendUrl}/my-account/)
  // WooCommerce My-Account accepts standard customer passwords and is not subject to LiteSpeed wp-login bot challenges.
  try {
    const myAccountUrl = `${backendUrl}/my-account/`;
    const preGet = await fetchWithTimeout(myAccountUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (preGet.status === 200) {
      const html = await preGet.text();
      const nonceMatch = html.match(/id="woocommerce-login-nonce"\s+name="woocommerce-login-nonce"\s+value="([^"]+)"/) ||
        html.match(/name="woocommerce-login-nonce"\s+value="([^"]+)"/);
      const nonce = nonceMatch ? nonceMatch[1] : '';

      const baseCookieHeader = buildCookieHeaderFromSetCookies(preGet.setCookies);

      for (const candidate of candidates) {
        try {
          const bodyParams = new URLSearchParams({
            username: candidate,
            password,
            _wp_http_referer: '/my-account/',
            login: 'Log in',
          });
          if (nonce) {
            bodyParams.set('woocommerce-login-nonce', nonce);
          }

          const loginPost = await fetchWithTimeout(myAccountUrl, {
            method: 'POST',
            redirect: 'manual',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              Cookie: baseCookieHeader,
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            body: bodyParams.toString(),
          });

          const postCookies = loginPost.setCookies || [];
          const loggedInCookie = postCookies.find((c) => /wordpress_logged_in_/i.test(c));
          if (loggedInCookie) {
            const match = loggedInCookie.match(/wordpress_logged_in_[^=]*=([^%|;]+)/i);
            const verifiedUsername = match ? decodeURIComponent(match[1]) : candidate;
            return {
              authenticated: true,
              resolvedEmail: candidate.includes('@') ? sanitizeEmail(candidate) : undefined,
              remoteUser: {
                id: Math.floor(10000 + Math.random() * 90000),
                name: verifiedUsername,
                slug: verifiedUsername,
                email: candidate.includes('@') ? candidate : undefined,
              },
            };
          }
        } catch {
          // Try next candidate
        }
      }
    }
  } catch {
    // Continue to next authentication fallback
  }

  // 2. Direct WordPress REST API authentication (/wp-json/wp/v2/users/me)
  for (const candidate of candidates) {
    try {
      const basicAuth = 'Basic ' + Buffer.from(`${candidate}:${password}`).toString('base64');
      const meResp = await fetchWithTimeout(`${backendUrl}/wp-json/wp/v2/users/me`, {
        method: 'GET',
        headers: {
          Authorization: basicAuth,
          Accept: 'application/json',
        },
      });

      if (meResp.status === 200) {
        const userData = (await meResp.json()) as { id?: number; name?: string; slug?: string; email?: string };
        if (userData && typeof userData.id === 'number') {
          return {
            authenticated: true,
            resolvedEmail: userData.email ? sanitizeEmail(userData.email) : undefined,
            remoteUser: {
              id: userData.id,
              name: userData.name || candidate,
              slug: userData.slug || candidate,
              email: userData.email,
            },
          };
        }
      }
    } catch {
      // Continue to next candidate or fallback method
    }
  }

  // 3. WordPress JWT Auth endpoint check (if plugin installed or configured)
  let shouldTryWpLogin = wpJwtEndpointUnavailable && !cfg.wordpress.jwtEndpoint;
  let jwtSawJsonResponse = false;

  if (!shouldTryWpLogin) {
    const jwtUrl = cfg.wordpress.jwtEndpoint || `${backendUrl}/wp-json/jwt-auth/v1/token`;
    for (const candidate of candidates) {
      try {
        const wpAuthResp = await fetchWithTimeout(jwtUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ username: candidate, password }),
        });

        const rawText = await wpAuthResp.text();
        const contentType = (wpAuthResp.headers.get('content-type') || '').toLowerCase();
        const isHtml = contentType.includes('text/html') || rawText.trimStart().startsWith('<');

        if (isHtml || wpAuthResp.status === 404 || wpAuthResp.status === 405 || wpAuthResp.status >= 500) {
          if (!cfg.wordpress.jwtEndpoint) {
            wpJwtEndpointUnavailable = true;
          }
          shouldTryWpLogin = true;
          break;
        }

        let parsed: { token?: string; user_email?: string; code?: string; message?: string } = {};
        try {
          parsed = JSON.parse(rawText) as typeof parsed;
        } catch {
          if (!cfg.wordpress.jwtEndpoint) {
            wpJwtEndpointUnavailable = true;
          }
          shouldTryWpLogin = true;
          break;
        }

        if (wpAuthResp.ok && (parsed.token || parsed.user_email)) {
          return {
            authenticated: true,
            resolvedEmail: parsed.user_email ? sanitizeEmail(parsed.user_email) : undefined,
          };
        }

        const errCode = String(parsed.code || '').toLowerCase();
        if (errCode === 'rest_no_route' || (!errCode.includes('jwt_auth') && wpAuthResp.status === 403)) {
          if (!cfg.wordpress.jwtEndpoint) {
            wpJwtEndpointUnavailable = true;
          }
          shouldTryWpLogin = true;
          break;
        }

        jwtSawJsonResponse = true;
      } catch {
        shouldTryWpLogin = true;
        break;
      }
    }

    if (!shouldTryWpLogin) {
      shouldTryWpLogin = true;
    }
  }

  // 3. Fallback: wp-login.php form submit
  if (shouldTryWpLogin) {
    const loginUrl = `${backendUrl}/wp-login.php`;
    let cookieHeader = 'wordpress_test_cookie=WP%20Cookie%20check';

    try {
      const preGet = await fetchWithTimeout(loginUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      const preHtml = await preGet.text();
      if (preGet.status === 200 && isWordPressLoginHtml(preHtml)) {
        cookieHeader = buildCookieHeaderFromSetCookies(preGet.setCookies, [
          'wordpress_test_cookie=WP%20Cookie%20check',
        ]);
      }
    } catch {
      // Ignore pre-get errors
    }

    for (const candidate of candidates) {
      try {
        const wpLoginResp = await fetchWithTimeout(loginUrl, {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            Cookie: cookieHeader,
          },
          body: new URLSearchParams({
            log: candidate,
            pwd: password,
            'wp-submit': 'Log In',
            testcookie: '1',
            redirect_to: `${backendUrl}/my-account/`,
          }).toString(),
        });

        const allSetCookies = wpLoginResp.setCookies.join('; ');
        const hasLoggedInCookie = /wordpress_logged_in_/i.test(allSetCookies);
        const isRedirect = wpLoginResp.status >= 300 && wpLoginResp.status < 400;
        if (isRedirect && hasLoggedInCookie) {
          return { authenticated: true };
        }
      } catch {
        // Continue
      }
    }
  }

  return { authenticated: false };
}

async function findWooCustomerByUsernameOrEmail(rawIdentifier: string): Promise<CustomerProfile | null> {
  const trimmed = sanitizePlainText(rawIdentifier, 180);
  if (!trimmed) return null;

  if (isDevFixtureMode()) {
    const lower = trimmed.toLowerCase();
    const byEmail = devCustomerStore.get(lower);
    if (byEmail) {
      const { passwordHash: _ignored, ...profile } = byEmail;
      return profile;
    }
    for (const record of devCustomerStore.values()) {
      if (record.username.toLowerCase() === lower || record.email.toLowerCase() === lower) {
        const { passwordHash: _ignored, ...profile } = record;
        return profile;
      }
    }
    return null;
  }

  if (trimmed.includes('@')) {
    const byEmail = await findWooCustomerByEmail(trimmed);
    if (byEmail) return byEmail;
  }

  const lower = trimmed.toLowerCase();
  const { data } = await wooRestRequest<WooRawCustomer[]>('customers', {
    query: { search: trimmed, role: 'all', per_page: 20 },
  });
  const matched = data.find(
    (c) => c.username.toLowerCase() === lower || c.email.toLowerCase() === lower
  );
  return matched ? mapWooCustomer(matched) : null;
}

export async function authenticateCustomer(input: {
  emailOrUsername: string;
  password: string;
}): Promise<{ customer: CustomerProfile; sessionToken: string }> {
  assertWooConfiguredInProd();
  const rawIdentifier = sanitizePlainText(input.emailOrUsername, 180);
  const identifierLower = rawIdentifier.toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';

  if (!rawIdentifier || !password) {
    throw new UpstreamApiError(
      'Please provide both your email or username and password.',
      400,
      'INVALID_CREDENTIALS'
    );
  }

  try {
    const debugCfg = getServerConfig();
    fs.mkdirSync('.data', { recursive: true });
    fs.writeFileSync('.data/debug-auth.json', JSON.stringify({
      identifierLower,
      hasRecord: devCustomerStore.has(identifierLower),
      storeKeys: Array.from(devCustomerStore.keys()),
      isDev: isDevFixtureMode(),
      hasConsumerKey: Boolean(debugCfg.woo.consumerKey),
      hasConsumerSecret: Boolean(debugCfg.woo.consumerSecret),
      storeUrl: debugCfg.woo.storeUrl,
    }, null, 2));
  } catch {}
  if (isDevFixtureMode()) {
    let devRecord = devCustomerStore.get(identifierLower);
    if (!devRecord) {
      for (const record of devCustomerStore.values()) {
        if (record.username.toLowerCase() === identifierLower) {
          devRecord = record;
          break;
        }
      }
    }
    if (devRecord && verifyDevPassword(password, devRecord.passwordHash)) {
      const { passwordHash: _ignored, ...profile } = devRecord;
      remoteCustomerCache.set(profile.id, profile);
      const sessionToken = signSessionToken({
        customerId: profile.id,
        email: profile.email,
        firstName: profile.first_name,
        lastName: profile.last_name,
        role: 'customer',
        isDevFixture: true,
      });
      return { customer: profile, sessionToken };
    }
  }

  // 2. Query WooCommerce REST if keys configured
  let customer: CustomerProfile | null = null;
  if (isWooRestConfigured()) {
    customer = await findWooCustomerByUsernameOrEmail(rawIdentifier).catch(() => null);
  }

  const credentialCandidates = [
    customer?.username,
    rawIdentifier,
    identifierLower,
    customer?.email,
  ].filter((v): v is string => Boolean(v));

  // 3. Verify against live WordPress
  const verification = await verifyLiveWordPressPassword(credentialCandidates, password);
  if (!verification.authenticated) {
    throw new UpstreamApiError('Invalid email/username or password.', 401, 'AUTH_FAILED');
  }

  if (!customer && isWooRestConfigured()) {
    customer = await findWooCustomerByUsernameOrEmail(verification.resolvedEmail || rawIdentifier).catch(() => null);
  }

  if (!customer) {
    const remote = verification.remoteUser;
    const resolvedEmail =
      verification.resolvedEmail ||
      (remote?.email ? sanitizeEmail(remote.email) : '') ||
      (rawIdentifier.includes('@')
        ? sanitizeEmail(rawIdentifier)
        : `${rawIdentifier.toLowerCase().replace(/[^a-z0-9._-]/g, '')}@kirasecretskincare1.com`);

    const fullName = remote?.name || rawIdentifier.split('@')[0];
    const nameParts = fullName.split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || 'Customer';
    const lastName = nameParts.slice(1).join(' ') || '';

    customer = {
      id: remote?.id || Math.floor(10000 + Math.random() * 90000),
      email: resolvedEmail,
      first_name: firstName,
      last_name: lastName,
      display_name: fullName,
      username: remote?.slug || rawIdentifier,
      billing: {
        first_name: firstName,
        last_name: lastName,
        company: '',
        address_1: '',
        address_2: '',
        city: '',
        state: '',
        postcode: '',
        country: 'NG',
        email: resolvedEmail,
        phone: '',
      },
      shipping: {
        first_name: firstName,
        last_name: lastName,
        company: '',
        address_1: '',
        address_2: '',
        city: '',
        state: '',
        postcode: '',
        country: 'NG',
      },
    };
  }

  remoteCustomerCache.set(customer.id, customer);

  const sessionToken = signSessionToken({
    customerId: customer.id,
    email: customer.email,
    firstName: customer.first_name,
    lastName: customer.last_name,
    role: 'customer',
  });

  return { customer, sessionToken };
}

function buildWordPressSafeUsername(email: string, withSuffix = false): string {
  const localPart = email.split('@')[0] || 'customer';
  const base = localPart
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 40) || 'customer';
  if (!withSuffix) return base;
  return `${base.slice(0, 34)}_${crypto.randomBytes(2).toString('hex')}`;
}

export async function registerCustomer(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}): Promise<{ customer: CustomerProfile; sessionToken: string }> {
  assertWooConfiguredInProd();
  const email = sanitizeEmail(input.email);
  const firstName = sanitizePlainText(input.firstName, 80);
  const lastName = sanitizePlainText(input.lastName, 80);
  const password = typeof input.password === 'string' ? input.password : '';

  if (!email || !firstName || !lastName) {
    throw new UpstreamApiError('Please provide a valid email, first name, and last name.', 400, 'VALIDATION_ERROR');
  }
  if (password.length < 8) {
    throw new UpstreamApiError('Password must be at least 8 characters long.', 400, 'WEAK_PASSWORD');
  }

  if (isDevFixtureMode()) {
    if (devCustomerStore.has(email)) {
      throw new UpstreamApiError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }
    const id = Math.floor(2000 + Math.random() * 8000);
    const profile: CustomerProfile = {
      id,
      email,
      first_name: firstName,
      last_name: lastName,
      display_name: `${firstName} ${lastName}`.trim(),
      username: buildWordPressSafeUsername(email, false),
      billing: {
        first_name: firstName,
        last_name: lastName,
        address_1: '',
        city: '',
        state: '',
        country: 'NG',
        email,
        phone: '',
      },
      shipping: {
        first_name: firstName,
        last_name: lastName,
        address_1: '',
        city: '',
        state: '',
        country: 'NG',
      },
      orders_count: 0,
      isDevFixture: true,
    };
    devCustomerStore.set(email, {
      ...profile,
      passwordHash: hashDevPassword(password),
    });

    const sessionToken = signSessionToken({
      customerId: profile.id,
      email: profile.email,
      firstName: profile.first_name,
      lastName: profile.last_name,
      role: 'customer',
      isDevFixture: true,
    });
    return { customer: profile, sessionToken };
  }

  const existingCustomer = await findWooCustomerByEmail(email).catch(() => null);
  if (existingCustomer) {
    throw new UpstreamApiError(
      'An account with this email already exists. Please sign in or reset your password.',
      409,
      'EMAIL_EXISTS'
    );
  }

  const createInWoo = async (username: string) =>
    wooRestRequest<WooRawCustomer>('customers', {
      method: 'POST',
      body: {
        email,
        first_name: firstName,
        last_name: lastName,
        username,
        password,
      },
    });

  let createdData: WooRawCustomer;
  try {
    const res = await createInWoo(buildWordPressSafeUsername(email, false));
    createdData = res.data;
  } catch (err) {
    if (err instanceof UpstreamApiError) {
      const msgLower = err.message.toLowerCase();
      if (msgLower.includes('email') && msgLower.includes('already')) {
        throw new UpstreamApiError(
          'An account with this email already exists. Please sign in or reset your password.',
          409,
          'EMAIL_EXISTS'
        );
      }
      if (msgLower.includes('username')) {
        const retryRes = await createInWoo(buildWordPressSafeUsername(email, true));
        createdData = retryRes.data;
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }

  const customer = mapWooCustomer(createdData);
  const sessionToken = signSessionToken({
    customerId: customer.id,
    email: customer.email,
    firstName: customer.first_name,
    lastName: customer.last_name,
    role: 'customer',
  });

  return { customer, sessionToken };
}

export async function findWooCustomerByEmail(email: string): Promise<CustomerProfile | null> {
  const cleanEmail = sanitizeEmail(email);
  if (!cleanEmail) return null;

  if (isDevFixtureMode()) {
    const found = devCustomerStore.get(cleanEmail);
    if (!found) return null;
    const { passwordHash: _ignored, ...profile } = found;
    return profile;
  }

  const { data } = await wooRestRequest<WooRawCustomer[]>('customers', {
    query: { email: cleanEmail, role: 'all', per_page: 20 },
  });
  if (data.length) {
    return mapWooCustomer(data[0]);
  }

  const { data: searched } = await wooRestRequest<WooRawCustomer[]>('customers', {
    query: { search: cleanEmail, role: 'all', per_page: 20 },
  });
  const exact = searched.find((c) => c.email.toLowerCase() === cleanEmail.toLowerCase());
  return exact ? mapWooCustomer(exact) : null;
}

export async function getCustomerById(customerId: number): Promise<CustomerProfile | null> {
  assertWooConfiguredInProd();
  if (isDevFixtureMode()) {
    for (const record of devCustomerStore.values()) {
      if (record.id === customerId) {
        const { passwordHash: _ignored, ...profile } = record;
        return profile;
      }
    }
  }

  const cached = remoteCustomerCache.get(customerId);
  if (cached) {
    return cached;
  }

  if (isWooRestConfigured()) {
    try {
      const { data } = await wooRestRequest<WooRawCustomer>(`customers/${customerId}`);
      const mapped = mapWooCustomer(data);
      remoteCustomerCache.set(mapped.id, mapped);
      return mapped;
    } catch {
      return cached || null;
    }
  }

  return cached || null;
}

function sanitizeAddressPatch(
  addr: Partial<CustomerAddress> | undefined,
  includeContact = false
): Partial<CustomerAddress> | undefined {
  if (!addr || typeof addr !== 'object') return undefined;
  const clean: Partial<CustomerAddress> = {};
  if (typeof addr.first_name === 'string') clean.first_name = sanitizePlainText(addr.first_name, 80);
  if (typeof addr.last_name === 'string') clean.last_name = sanitizePlainText(addr.last_name, 80);
  if (typeof addr.company === 'string') clean.company = sanitizePlainText(addr.company, 100);
  if (typeof addr.address_1 === 'string') clean.address_1 = sanitizePlainText(addr.address_1, 200);
  if (typeof addr.address_2 === 'string') clean.address_2 = sanitizePlainText(addr.address_2, 200);
  if (typeof addr.city === 'string') clean.city = sanitizePlainText(addr.city, 100);
  if (typeof addr.state === 'string') clean.state = sanitizePlainText(addr.state, 100);
  if (typeof addr.postcode === 'string') clean.postcode = sanitizePlainText(addr.postcode, 30);
  if (typeof addr.country === 'string') {
    clean.country = sanitizePlainText(addr.country, 10).toUpperCase() || 'NG';
  }
  if (includeContact) {
    if (typeof addr.phone === 'string') clean.phone = sanitizePlainText(addr.phone, 40);
    if (typeof addr.email === 'string') {
      const cleanEm = sanitizeEmail(addr.email);
      if (cleanEm) clean.email = cleanEm;
    }
  }
  return clean;
}

export async function updateCustomerProfile(
  customerId: number,
  updates: {
    first_name?: string;
    last_name?: string;
    billing?: Partial<CustomerAddress>;
    shipping?: Partial<CustomerAddress>;
  }
): Promise<CustomerProfile> {
  assertWooConfiguredInProd();

  const sanitizedPayload: {
    first_name?: string;
    last_name?: string;
    billing?: Partial<CustomerAddress>;
    shipping?: Partial<CustomerAddress>;
  } = {};

  if (typeof updates?.first_name === 'string' && sanitizePlainText(updates.first_name, 80)) {
    sanitizedPayload.first_name = sanitizePlainText(updates.first_name, 80);
  }
  if (typeof updates?.last_name === 'string' && sanitizePlainText(updates.last_name, 80)) {
    sanitizedPayload.last_name = sanitizePlainText(updates.last_name, 80);
  }
  const billingPatch = sanitizeAddressPatch(updates?.billing, true);
  if (billingPatch && Object.keys(billingPatch).length > 0) {
    sanitizedPayload.billing = billingPatch;
  }
  const shippingPatch = sanitizeAddressPatch(updates?.shipping, false);
  if (shippingPatch && Object.keys(shippingPatch).length > 0) {
    sanitizedPayload.shipping = shippingPatch;
  }

  if (isDevFixtureMode()) {
    for (const [key, record] of devCustomerStore.entries()) {
      if (record.id === customerId) {
        const updated: CustomerProfile & { passwordHash: string } = {
          ...record,
          first_name: sanitizedPayload.first_name ?? record.first_name,
          last_name: sanitizedPayload.last_name ?? record.last_name,
          billing: sanitizedPayload.billing
            ? { ...record.billing, ...sanitizedPayload.billing }
            : record.billing,
          shipping: sanitizedPayload.shipping
            ? { ...record.shipping, ...sanitizedPayload.shipping }
            : record.shipping,
        };
        devCustomerStore.set(key, updated);
        const { passwordHash: _ignored, ...profile } = updated;
        return profile;
      }
    }
    throw new UpstreamApiError('Customer record not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  const { data } = await wooRestRequest<WooRawCustomer>(`customers/${customerId}`, {
    method: 'PUT',
    body: sanitizedPayload,
  });
  return mapWooCustomer(data);
}

export async function updateCustomerAddress(
  customerId: number,
  addressType: 'billing' | 'shipping',
  rawAddress: Partial<CustomerAddress>
): Promise<CustomerProfile> {
  assertWooConfiguredInProd();
  if (addressType !== 'billing' && addressType !== 'shipping') {
    throw new UpstreamApiError('Invalid address type.', 400, 'VALIDATION_ERROR');
  }

  const firstName = sanitizePlainText(rawAddress?.first_name, 80);
  const lastName = sanitizePlainText(rawAddress?.last_name, 80);
  const address1 = sanitizePlainText(rawAddress?.address_1, 200);
  const address2 = sanitizePlainText(rawAddress?.address_2, 200);
  const company = sanitizePlainText(rawAddress?.company, 100);
  const city = sanitizePlainText(rawAddress?.city, 100);
  const state = sanitizePlainText(rawAddress?.state, 100);
  const postcode = sanitizePlainText(rawAddress?.postcode, 30);
  const country = (sanitizePlainText(rawAddress?.country || 'NG', 10) || 'NG').toUpperCase();
  const phone = sanitizePlainText(rawAddress?.phone, 40);
  const email = rawAddress?.email ? sanitizeEmail(rawAddress.email) : '';

  if (!firstName || !lastName || !address1 || !city || !state || !country) {
    throw new UpstreamApiError(
      'Please fill in first name, last name, street address, city, state/region, and country.',
      400,
      'ADDRESS_VALIDATION_ERROR'
    );
  }

  if (country === 'NG') {
    const normalizedState = state
      .toUpperCase()
      .replace(/[()]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\s+STATE$/, '')
      .trim();
    if (!NIGERIAN_STATES.has(normalizedState)) {
      throw new UpstreamApiError(
        'Please select or enter a valid Nigerian state (or FCT Abuja).',
        400,
        'INVALID_NIGERIAN_STATE'
      );
    }
  }

  if (addressType === 'billing') {
    if (!phone || phone.replace(/[^0-9+]/g, '').length < 7) {
      throw new UpstreamApiError(
        'Please provide a valid billing phone number.',
        400,
        'INVALID_PHONE'
      );
    }
    if (country === 'NG') {
      const digits = phone.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 14) {
        throw new UpstreamApiError(
          'Please enter a valid Nigerian phone number (e.g. 08031234567 or +2348031234567).',
          400,
          'INVALID_NIGERIAN_PHONE'
        );
      }
    }
    if (rawAddress?.email && !email) {
      throw new UpstreamApiError('Please provide a valid billing email address.', 400, 'INVALID_EMAIL');
    }
  }

  const addressPayload: CustomerAddress = {
    first_name: firstName,
    last_name: lastName,
    company,
    address_1: address1,
    address_2: address2,
    city,
    state,
    postcode,
    country,
    ...(addressType === 'billing' ? { phone, ...(email ? { email } : {}) } : {}),
  };

  return updateCustomerProfile(
    customerId,
    addressType === 'billing' ? { billing: addressPayload } : { shipping: addressPayload }
  );
}

export async function updateAccountDetails(
  customerId: number,
  input: {
    first_name: string;
    last_name: string;
    display_name?: string;
    email: string;
    current_password?: string;
    new_password?: string;
  }
): Promise<{ customer: CustomerProfile; sessionToken: string }> {
  assertWooConfiguredInProd();

  const firstName = sanitizePlainText(input.first_name, 80);
  const lastName = sanitizePlainText(input.last_name, 80);
  const displayName = sanitizePlainText(input.display_name || `${firstName} ${lastName}`, 120);
  const email = sanitizeEmail(input.email);
  const currentPassword = typeof input.current_password === 'string' ? input.current_password : '';
  const newPassword = typeof input.new_password === 'string' ? input.new_password : '';

  if (!firstName || !lastName || !email) {
    throw new UpstreamApiError(
      'First name, last name, and a valid email address are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const wantsPasswordChange = Boolean(newPassword);
  if (wantsPasswordChange) {
    if (!currentPassword) {
      throw new UpstreamApiError(
        'Please enter your current password to set a new password.',
        400,
        'CURRENT_PASSWORD_REQUIRED'
      );
    }
    if (newPassword.length < 8) {
      throw new UpstreamApiError(
        'New password must be at least 8 characters long.',
        400,
        'WEAK_PASSWORD'
      );
    }
  }

  if (isDevFixtureMode()) {
    let foundKey: string | null = null;
    let foundRecord: (CustomerProfile & { passwordHash: string }) | null = null;
    for (const [key, record] of devCustomerStore.entries()) {
      if (record.id === customerId) {
        foundKey = key;
        foundRecord = record;
        break;
      }
    }
    if (!foundRecord || !foundKey) {
      throw new UpstreamApiError('Customer record not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    if (email !== foundRecord.email && devCustomerStore.has(email)) {
      throw new UpstreamApiError('Another account already uses that email address.', 409, 'EMAIL_EXISTS');
    }

    if (wantsPasswordChange && !verifyDevPassword(currentPassword, foundRecord.passwordHash)) {
      throw new UpstreamApiError('Your current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }

    const updatedRecord: CustomerProfile & { passwordHash: string } = {
      ...foundRecord,
      email,
      first_name: firstName,
      last_name: lastName,
      display_name: displayName,
      billing: { ...foundRecord.billing, email },
      passwordHash: wantsPasswordChange ? hashDevPassword(newPassword) : foundRecord.passwordHash,
    };

    if (email !== foundKey) {
      devCustomerStore.delete(foundKey);
    }
    devCustomerStore.set(email, updatedRecord);
    const { passwordHash: _ignored, ...profile } = updatedRecord;
    const sessionToken = signSessionToken({
      customerId: profile.id,
      email: profile.email,
      firstName: profile.first_name,
      lastName: profile.last_name,
      role: 'customer',
      isDevFixture: true,
    });
    return { customer: profile, sessionToken };
  }

  const existing = await getCustomerById(customerId);
  if (!existing) {
    throw new UpstreamApiError('Customer record not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  if (wantsPasswordChange) {
    const result = await verifyLiveWordPressPassword(
      [existing.username, existing.email].filter(Boolean),
      currentPassword
    );
    if (!result.authenticated) {
      throw new UpstreamApiError('Your current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }
  }

  const body: Record<string, unknown> = {
    first_name: firstName,
    last_name: lastName,
    email,
    meta_data: [{ key: '_kira_display_name', value: displayName }],
  };
  if (wantsPasswordChange) {
    body.password = newPassword;
  }

  const { data } = await wooRestRequest<WooRawCustomer>(`customers/${customerId}`, {
    method: 'PUT',
    body,
  });

  const customer = mapWooCustomer(data);
  const sessionToken = signSessionToken({
    customerId: customer.id,
    email: customer.email,
    firstName: customer.first_name,
    lastName: customer.last_name,
    role: 'customer',
  });
  return { customer, sessionToken };
}

export async function requestPasswordReset(
  emailOrUsername: string
): Promise<{ accepted: boolean; message: string }> {
  assertWooConfiguredInProd();
  const rawIdentifier = sanitizePlainText(emailOrUsername, 180);
  if (!rawIdentifier || rawIdentifier.length < 2) {
    throw new UpstreamApiError(
      'Please enter your account email address or username.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (rawIdentifier.includes('@') && !sanitizeEmail(rawIdentifier)) {
    throw new UpstreamApiError('Please enter a valid email address.', 400, 'INVALID_EMAIL');
  }

  if (isDevFixtureMode()) {
    return {
      accepted: true,
      message:
        'If an account matches this email address or username, password reset instructions have been queued.',
    };
  }

  const cfg = getServerConfig();
  let wpLoginTarget = rawIdentifier.includes('@') ? sanitizeEmail(rawIdentifier) : rawIdentifier;

  if (isWooRestConfigured()) {
    const resolved = await findWooCustomerByUsernameOrEmail(rawIdentifier).catch(() => null);
    if (resolved?.username) {
      wpLoginTarget = resolved.username;
    }
  }

  const lostPwUrl = `${cfg.woo.storeUrl}/wp-login.php?action=lostpassword`;
  let cookieHeader = 'wordpress_test_cookie=WP%20Cookie%20check';

  const preGet = await fetchWithTimeout(lostPwUrl, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });
  const preHtml = await preGet.text();
  if (preGet.status >= 400 || (preGet.status === 200 && !isWordPressLoginHtml(preHtml))) {
    throw new UpstreamApiError(
      'Unable to reach the WordPress password reset service right now. Please contact our concierge via WhatsApp or email to reset your password.',
      502,
      'RESET_UNAVAILABLE'
    );
  }
  cookieHeader = buildCookieHeaderFromSetCookies(preGet.setCookies, [
    'wordpress_test_cookie=WP%20Cookie%20check',
  ]);

  const resetResp = await fetchWithTimeout(lostPwUrl, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      Cookie: cookieHeader,
    },
    body: new URLSearchParams({
      user_login: wpLoginTarget,
      redirect_to: '',
      'wp-submit': 'Get New Password',
    }).toString(),
  });

  if (resetResp.status === 403 || resetResp.status === 404 || resetResp.status >= 500) {
    throw new UpstreamApiError(
      'Unable to reach the WordPress password reset service right now. Please contact our concierge via WhatsApp or email to reset your password.',
      502,
      'RESET_UNAVAILABLE'
    );
  }

  if (resetResp.status >= 300 && resetResp.status < 400) {
    const location = resetResp.headers.get('location') || '';
    if (resetResp.status === 301 && !/checkemail=|wp-login\.php/i.test(location)) {
      throw new UpstreamApiError(
        'Password reset endpoint redirected away from WordPress. Please contact support to reset your password.',
        502,
        'RESET_UNAVAILABLE'
      );
    }
  } else if (resetResp.status === 200) {
    const postHtml = await resetResp.text();
    if (!isWordPressLoginHtml(postHtml)) {
      throw new UpstreamApiError(
        'Password reset endpoint returned an unexpected storefront response. Please contact support to reset your password.',
        502,
        'RESET_UNAVAILABLE'
      );
    }
  }

  return {
    accepted: true,
    message:
      'If an account is registered for that email or username, WordPress has sent password reset instructions.',
  };
}

export async function getCustomerPaymentMethods(customerId: number): Promise<{
  methods: SavedPaymentMethod[];
  capabilities: PaymentTokenCapabilities;
}> {
  assertWooConfiguredInProd();
  const capabilities = await inspectPaymentTokenCapabilities();
  if (!capabilities.supported || !isWooRestConfigured()) {
    return { methods: [], capabilities };
  }

  try {
    const { data } = await wooRestRequest<WooRawPaymentToken[]>('payment_tokens', {
      query: { customer_id: customerId },
    });
    const methods: SavedPaymentMethod[] = (Array.isArray(data) ? data : []).map((t) => {
      const brand = sanitizePlainText(t.card_type || t.type || 'Card', 40);
      const last4 = sanitizePlainText(t.last4 || '', 8);
      return {
        id: Number(t.id),
        gateway_id: sanitizePlainText(t.gateway_id, 60),
        type: sanitizePlainText(t.type, 40),
        last4: last4 || undefined,
        brand: brand || undefined,
        expiry_month: t.expiry_month ? sanitizePlainText(t.expiry_month, 4) : undefined,
        expiry_year: t.expiry_year ? sanitizePlainText(t.expiry_year, 6) : undefined,
        is_default: Boolean(t.is_default),
        label: last4 ? `${brand.toUpperCase()} ending in ${last4}` : `${brand} (${t.gateway_id})`,
      };
    });
    return { methods, capabilities };
  } catch {
    return { methods: [], capabilities };
  }
}

export async function addCustomerPaymentMethod(
  customerId: number,
  input: {
    gateway_id?: string;
    token?: string;
    card_number?: unknown;
    cvv?: unknown;
  }
): Promise<SavedPaymentMethod> {
  assertWooConfiguredInProd();
  // Strictly refuse raw card PAN / CVV fields
  if (input.card_number !== undefined || input.cvv !== undefined) {
    throw new UpstreamApiError(
      'Raw card numbers and CVVs are never accepted or stored. Only gateway-issued payment tokens are permitted.',
      400,
      'RAW_CARD_DATA_REJECTED'
    );
  }

  const capabilities = await inspectPaymentTokenCapabilities();
  if (!capabilities.supported || !isWooRestConfigured()) {
    throw new UpstreamApiError(
      capabilities.reason || 'Payment method tokenization is not supported by active gateways.',
      400,
      'TOKENIZATION_NOT_SUPPORTED'
    );
  }

  const gatewayId = sanitizePlainText(input.gateway_id, 60);
  const token = sanitizePlainText(input.token, 200);
  if (!gatewayId || !token) {
    throw new UpstreamApiError(
      'A gateway identifier and tokenized payment reference are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const { data } = await wooRestRequest<WooRawPaymentToken>('payment_tokens', {
    method: 'POST',
    body: {
      customer_id: customerId,
      gateway_id: gatewayId,
      token,
    },
  });

  return {
    id: Number(data.id),
    gateway_id: sanitizePlainText(data.gateway_id, 60),
    type: sanitizePlainText(data.type || 'CC', 40),
    last4: data.last4,
    brand: data.card_type,
    expiry_month: data.expiry_month,
    expiry_year: data.expiry_year,
    is_default: Boolean(data.is_default),
    label: data.last4 ? `Card ending in ${data.last4}` : data.gateway_id,
  };
}

export async function deleteCustomerPaymentMethod(
  customerId: number,
  tokenId: number
): Promise<{ deleted: boolean }> {
  assertWooConfiguredInProd();
  const cleanTokenId = Number(tokenId);
  if (!Number.isInteger(cleanTokenId) || cleanTokenId <= 0) {
    throw new UpstreamApiError('Invalid payment method identifier.', 400, 'VALIDATION_ERROR');
  }

  const { methods, capabilities } = await getCustomerPaymentMethods(customerId);
  if (!capabilities.supported || !isWooRestConfigured()) {
    throw new UpstreamApiError(
      'Payment method tokenization is not supported by active gateways.',
      400,
      'TOKENIZATION_NOT_SUPPORTED'
    );
  }

  if (!methods.some((m) => m.id === cleanTokenId)) {
    throw new UpstreamApiError('Saved payment method not found for your account.', 404, 'TOKEN_NOT_FOUND');
  }

  await wooRestRequest(`payment_tokens/${cleanTokenId}`, {
    method: 'DELETE',
    query: { force: true },
  });
  return { deleted: true };
}

export async function setDefaultCustomerPaymentMethod(
  customerId: number,
  tokenId: number
): Promise<{ updated: boolean }> {
  assertWooConfiguredInProd();
  const cleanTokenId = Number(tokenId);
  if (!Number.isInteger(cleanTokenId) || cleanTokenId <= 0) {
    throw new UpstreamApiError('Invalid payment method identifier.', 400, 'VALIDATION_ERROR');
  }

  const { methods, capabilities } = await getCustomerPaymentMethods(customerId);
  if (!capabilities.supported || !isWooRestConfigured()) {
    throw new UpstreamApiError(
      'Payment method tokenization is not supported by active gateways.',
      400,
      'TOKENIZATION_NOT_SUPPORTED'
    );
  }

  if (!methods.some((m) => m.id === cleanTokenId)) {
    throw new UpstreamApiError('Saved payment method not found for your account.', 404, 'TOKEN_NOT_FOUND');
  }

  await wooRestRequest(`payment_tokens/${cleanTokenId}`, {
    method: 'PUT',
    body: { is_default: true },
  });
  return { updated: true };
}

const devWishlistStore = new Map<number, number[]>();

export async function getCustomerWishlist(customerId: number): Promise<number[]> {
  if (isDevFixtureMode()) {
    return devWishlistStore.get(customerId) || [];
  }
  const { data } = await wooRestRequest<WooRawCustomer>(`customers/${customerId}`);
  const meta = data.meta_data?.find((m) => m.key === '_kira_wishlist_ids' || m.key === 'yith_wcwl_products');
  if (meta && Array.isArray(meta.value)) {
    return meta.value.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  }
  return [];
}

export async function saveCustomerWishlist(customerId: number, productIds: number[]): Promise<number[]> {
  const cleanIds = Array.from(
    new Set(productIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))
  ).slice(0, 100);

  if (isDevFixtureMode()) {
    devWishlistStore.set(customerId, cleanIds);
    return cleanIds;
  }

  await wooRestRequest<WooRawCustomer>(`customers/${customerId}`, {
    method: 'PUT',
    body: {
      meta_data: [{ key: '_kira_wishlist_ids', value: cleanIds }],
    },
  });
  return cleanIds;
}
