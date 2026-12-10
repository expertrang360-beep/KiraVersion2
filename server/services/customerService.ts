import crypto from 'crypto';
import { assertWooConfiguredInProd, getServerConfig, isDevFixtureMode } from '../config';
import { devCustomerStore } from '../devFixtures';
import { fetchWithTimeout, UpstreamApiError, wooRestRequest } from '../httpClient';
import { sanitizeEmail, sanitizePlainText, signSessionToken } from '../security';
import type { CustomerAddress, CustomerProfile } from '../../src/types/commerce';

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
  return {
    id: raw.id,
    email: raw.email,
    first_name: sanitizePlainText(raw.first_name, 80),
    last_name: sanitizePlainText(raw.last_name, 80),
    username: sanitizePlainText(raw.username, 80),
    billing: {
      first_name: sanitizePlainText(raw.billing?.first_name || raw.first_name, 80),
      last_name: sanitizePlainText(raw.billing?.last_name || raw.last_name, 80),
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
      first_name: sanitizePlainText(raw.shipping?.first_name || raw.first_name, 80),
      last_name: sanitizePlainText(raw.shipping?.last_name || raw.last_name, 80),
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

export async function authenticateCustomer(input: {
  emailOrUsername: string;
  password: string;
}): Promise<{ customer: CustomerProfile; sessionToken: string }> {
  assertWooConfiguredInProd();
  const identifier = sanitizePlainText(input.emailOrUsername, 180).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';

  if (!identifier || !password) {
    throw new UpstreamApiError('Please provide both your email and password.', 400, 'INVALID_CREDENTIALS');
  }

  if (isDevFixtureMode()) {
    const devRecord = devCustomerStore.get(identifier);
    if (!devRecord || !verifyDevPassword(password, devRecord.passwordHash)) {
      throw new UpstreamApiError(
        'Invalid email or password. Register a new development account to test.',
        401,
        'AUTH_FAILED'
      );
    }
    const { passwordHash: _ignored, ...profile } = devRecord;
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

  const cfg = getServerConfig();
  // Verify credentials against WordPress JWT Authentication plugin if available,
  // or fall back to standard WordPress wp-login.php verification so existing WP/Woo users work without extra plugins.
  let lookupIdentifier = identifier;
  let useWpLoginFallback = wpJwtEndpointUnavailable && !cfg.wordpress.jwtEndpoint;

  if (!useWpLoginFallback) {
    const jwtUrl = cfg.wordpress.jwtEndpoint || `${cfg.woo.storeUrl}/wp-json/jwt-auth/v1/token`;
    const wpAuthResp = await fetchWithTimeout(jwtUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username: identifier, password }),
    });

    if (wpAuthResp.ok) {
      const authData = (await wpAuthResp.json()) as {
        user_email?: string;
      };
      lookupIdentifier = sanitizeEmail(authData.user_email || identifier) || identifier;
    } else if (wpAuthResp.status === 404 && !cfg.wordpress.jwtEndpoint) {
      wpJwtEndpointUnavailable = true;
      useWpLoginFallback = true;
    } else {
      throw new UpstreamApiError('Invalid email or password.', 401, 'AUTH_FAILED');
    }
  }

  if (useWpLoginFallback) {
    const wpLoginResp = await fetchWithTimeout(`${cfg.woo.storeUrl}/wp-login.php`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'text/html,application/xhtml+xml',
        Cookie: 'wordpress_test_cookie=WP%20Cookie%20check',
      },
      body: new URLSearchParams({
        log: identifier,
        pwd: password,
        'wp-submit': 'Log In',
        testcookie: '1',
        redirect_to: `${cfg.woo.storeUrl}/my-account/`,
      }).toString(),
    });

    const setCookieHeader = wpLoginResp.headers.get('set-cookie') || '';
    const hasLoggedInCookie = /wordpress_logged_in_/i.test(setCookieHeader);
    if (wpLoginResp.status !== 302 || !hasLoggedInCookie) {
      throw new UpstreamApiError('Invalid email/username or password.', 401, 'AUTH_FAILED');
    }
  }

  let customer: CustomerProfile | null = null;
  if (lookupIdentifier.includes('@')) {
    customer = await findWooCustomerByEmail(lookupIdentifier);
  } else {
    const { data } = await wooRestRequest<WooRawCustomer[]>('customers', {
      query: { search: lookupIdentifier, role: 'all', per_page: 20 },
    });
    const matched = data.find(
      (c) => c.username.toLowerCase() === lookupIdentifier || c.email.toLowerCase() === lookupIdentifier
    );
    customer = matched ? mapWooCustomer(matched) : null;
  }

  if (!customer) {
    throw new UpstreamApiError('Customer profile could not be resolved in WooCommerce.', 404, 'CUSTOMER_NOT_FOUND');
  }

  const sessionToken = signSessionToken({
    customerId: customer.id,
    email: customer.email,
    firstName: customer.first_name,
    lastName: customer.last_name,
    role: 'customer',
  });

  return { customer, sessionToken };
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
      username: email.split('@')[0],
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

  const { data } = await wooRestRequest<WooRawCustomer>('customers', {
    method: 'POST',
    body: {
      email,
      first_name: firstName,
      last_name: lastName,
      username: email,
      password,
    },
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
    query: { email: cleanEmail },
  });
  return data.length ? mapWooCustomer(data[0]) : null;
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
    return null;
  }

  const { data } = await wooRestRequest<WooRawCustomer>(`customers/${customerId}`);
  return mapWooCustomer(data);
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
  if (includeContact && typeof addr.phone === 'string') {
    clean.phone = sanitizePlainText(addr.phone, 40);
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

export async function requestPasswordReset(email: string): Promise<{ accepted: boolean; message: string }> {
  assertWooConfiguredInProd();
  const cleanEmail = sanitizeEmail(email);
  if (!cleanEmail) {
    throw new UpstreamApiError('Please enter a valid email address.', 400, 'INVALID_EMAIL');
  }

  if (isDevFixtureMode()) {
    return {
      accepted: true,
      message:
        'If an account matches this email, password reset instructions are handled by WordPress once live SMTP is connected.',
    };
  }

  const cfg = getServerConfig();
  // Trigger WordPress lost-password flow safely without disclosing account existence
  await fetchWithTimeout(`${cfg.woo.storeUrl}/wp-login.php?action=lostpassword`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ user_login: cleanEmail, redirect_to: '' }).toString(),
  }).catch(() => null);

  return {
    accepted: true,
    message: 'If an account is registered for that address, WordPress has sent password reset instructions.',
  };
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
