import crypto from 'crypto';
import { assertWooConfiguredInProd, getServerConfig, isDevFixtureMode, isWooRestConfigured } from '../config';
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

async function verifyLiveWordPressPassword(identifier: string, password: string): Promise<boolean> {
  const cfg = getServerConfig();
  let useWpLoginFallback = wpJwtEndpointUnavailable && !cfg.wordpress.jwtEndpoint;

  if (!useWpLoginFallback) {
    const jwtUrl = cfg.wordpress.jwtEndpoint || `${cfg.woo.storeUrl}/wp-json/jwt-auth/v1/token`;
    const wpAuthResp = await fetchWithTimeout(jwtUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username: identifier, password }),
    });

    if (wpAuthResp.ok) {
      return true;
    }
    if (wpAuthResp.status === 404 && !cfg.wordpress.jwtEndpoint) {
      wpJwtEndpointUnavailable = true;
      useWpLoginFallback = true;
    } else {
      return false;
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
    return wpLoginResp.status === 302 && /wordpress_logged_in_/i.test(setCookieHeader);
  }

  return false;
}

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
        'Invalid email or password. Register a new account or check your credentials.',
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
      display_name: `${firstName} ${lastName}`.trim(),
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
    const valid = await verifyLiveWordPressPassword(existing.email || existing.username, currentPassword);
    if (!valid) {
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
        'If an account matches this email address, password reset instructions have been queued.',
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
    message:
      'If an account is registered for that address, WordPress has sent password reset instructions.',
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
