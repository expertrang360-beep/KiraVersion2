import crypto from 'crypto';
import { assertWooConfiguredInProd, isWooStoreConfigured } from '../config';
import { createEmptyDevCart, DEV_PRODUCTS, devCartStore } from '../devFixtures';
import {
  getCachedStoreApiNonce,
  invalidateCachedStoreApiNonce,
  UpstreamApiError,
  wooStoreApiRequest,
} from '../httpClient';
import { sanitizePlainText } from '../security';
import type { CartItem, CartState, CustomerAddress, ShippingRate } from '../../src/types/commerce';
import { calculateShippingForAddress } from './shippingService';

const devCartAddressStore = new Map<string, { country: string; state: string }>();

interface StoreApiCartRaw {
  items: Array<{
    key: string;
    id: number;
    quantity: number;
    name: string;
    sku: string;
    permalink?: string;
    variation?: Array<{ attribute: string; value: string }>;
    images?: Array<{ src: string }>;
    prices: {
      price: string;
      currency_code: string;
      currency_symbol: string;
      currency_minor_unit: number;
    };
    totals: {
      line_subtotal: string;
      line_total: string;
    };
  }>;
  items_count: number;
  coupons: Array<{
    code: string;
    discount_type: string;
    totals: { total_discount: string };
  }>;
  shipping_rates: Array<{
    package_id: number;
    shipping_rates: Array<{
      rate_id: string;
      name: string;
      description?: string;
      price: string;
      selected: boolean;
    }>;
  }>;
  totals: {
    total_items: string;
    total_discount: string;
    total_shipping: string;
    total_tax: string;
    total_price: string;
    currency_code: string;
    currency_symbol: string;
    currency_minor_unit: number;
  };
}

function formatMinorUnits(rawValue: string, minorUnit: number): string {
  const numeric = Number(rawValue || 0);
  if (minorUnit <= 0) return String(Math.round(numeric));
  return (numeric / Math.pow(10, minorUnit)).toFixed(minorUnit);
}

function extractSlugFromPermalink(permalink: string | undefined, fallbackName: string): string {
  if (permalink) {
    try {
      const parts = new URL(permalink).pathname.split('/').filter(Boolean);
      if (parts.length) return parts[parts.length - 1];
    } catch {
      // ignore
    }
  }
  return fallbackName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function mapStoreApiCart(raw: StoreApiCartRaw): CartState {
  const minor = Number(raw.totals?.currency_minor_unit ?? 2);
  const rates: ShippingRate[] = [];
  let selectedRate: string | null = null;

  for (const pkg of raw.shipping_rates || []) {
    for (const rate of pkg.shipping_rates || []) {
      rates.push({
        rate_id: rate.rate_id,
        name: sanitizePlainText(rate.name, 120),
        description: rate.description ? sanitizePlainText(rate.description, 200) : undefined,
        price: formatMinorUnits(rate.price, minor),
        selected: Boolean(rate.selected),
      });
      if (rate.selected) selectedRate = rate.rate_id;
    }
  }

  const items: CartItem[] = (raw.items || []).map((item) => ({
    key: item.key,
    id: item.id,
    name: sanitizePlainText(item.name, 180),
    slug: extractSlugFromPermalink(item.permalink, item.name),
    sku: sanitizePlainText(item.sku, 80),
    quantity: item.quantity,
    variation: (item.variation || []).map((v) => ({
      attribute: sanitizePlainText(v.attribute, 80),
      value: sanitizePlainText(v.value, 80),
    })),
    image: item.images?.[0]?.src || '',
    price: formatMinorUnits(item.prices?.price || '0', minor),
    line_subtotal: formatMinorUnits(item.totals?.line_subtotal || '0', minor),
    line_total: formatMinorUnits(item.totals?.line_total || '0', minor),
    stock_status: 'instock',
  }));

  return {
    items,
    item_count: Number(raw.items_count || 0),
    coupons: (raw.coupons || []).map((c) => ({
      code: c.code,
      discount_type: c.discount_type,
      discount_amount: formatMinorUnits(c.totals?.total_discount || '0', minor),
    })),
    shipping_rates: rates,
    selected_shipping_rate: selectedRate,
    currency: {
      code: raw.totals?.currency_code || 'NGN',
      symbol: raw.totals?.currency_symbol || '₦',
      minor_unit: minor,
    },
    totals: {
      subtotal: formatMinorUnits(raw.totals?.total_items || '0', minor),
      discount_total: formatMinorUnits(raw.totals?.total_discount || '0', minor),
      shipping_total: formatMinorUnits(raw.totals?.total_shipping || '0', minor),
      tax_total: formatMinorUnits(raw.totals?.total_tax || '0', minor),
      total: formatMinorUnits(raw.totals?.total_price || '0', minor),
    },
    source: 'woocommerce-store-api',
  };
}

function recalculateDevCart(cart: CartState, cartToken?: string): CartState {
  let subtotal = 0;
  let itemCount = 0;

  for (const item of cart.items) {
    const line = Number(item.price) * item.quantity;
    item.line_subtotal = String(line);
    item.line_total = String(line);
    subtotal += line;
    itemCount += item.quantity;
  }

  let discount = 0;
  for (const c of cart.coupons) {
    if (c.code.toUpperCase() === 'WELCOME10') {
      const amt = Math.round(subtotal * 0.1);
      c.discount_amount = String(amt);
      discount += amt;
    }
  }

  const addr = cartToken ? devCartAddressStore.get(cartToken) : undefined;
  const calc = calculateShippingForAddress({
    country: addr?.country || 'NG',
    state: addr?.state || 'Lagos',
    subtotalNgn: subtotal,
  });

  const previousSelected = cart.selected_shipping_rate;
  const hasPrevious = calc.rates.some((r) => r.rate_id === previousSelected);
  const nextSelected = hasPrevious ? previousSelected : calc.rates[0]?.rate_id || null;

  cart.selected_shipping_rate = nextSelected;
  cart.shipping_rates = calc.rates.map((r) => ({
    rate_id: r.rate_id,
    name: r.name,
    description: r.description,
    price: r.price,
    selected: r.rate_id === nextSelected,
  }));

  const chosenRate = cart.shipping_rates.find((r) => r.rate_id === cart.selected_shipping_rate);
  const shipping = cart.items.length > 0 && chosenRate ? Number(chosenRate.price) : 0;
  const total = Math.max(0, subtotal - discount + shipping);

  cart.item_count = itemCount;
  cart.totals = {
    subtotal: String(subtotal),
    discount_total: String(discount),
    shipping_total: String(shipping),
    tax_total: '0',
    total: String(total),
  };
  return cart;
}

function getOrCreateDevCart(cartToken?: string): { cart: CartState; cartToken: string } {
  const token = cartToken || `dev-cart-${crypto.randomUUID()}`;
  let cart = devCartStore.get(token);
  if (!cart) {
    cart = createEmptyDevCart();
    devCartStore.set(token, cart);
  }
  return { cart, cartToken: token };
}

export async function getCart(cartToken?: string): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const { data, cartToken: nextToken } = await wooStoreApiRequest<StoreApiCartRaw>('cart', {
    cartToken,
  });
  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

export async function addCartItem(
  cartToken: string | undefined,
  input: { productId: number; variationId?: number; quantity: number }
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const qty = Math.max(1, Math.min(25, Math.round(Number(input.quantity || 1))));

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    const product = DEV_PRODUCTS.find((p) => p.id === input.productId);
    if (!product) throw new Error('Product could not be found.');
    if (product.stock_status === 'outofstock') throw new Error('This product is currently out of stock.');

    let unitPrice = product.price;
    let sku = product.sku;
    let variationAttrs: Array<{ attribute: string; value: string }> = [];
    let resolvedVariationId = input.variationId;

    if (product.type === 'variable') {
      const variation =
        product.variations.find((v) => v.id === input.variationId) || product.variations[0];
      if (!variation) throw new Error('Please select a valid product option.');
      unitPrice = variation.price;
      sku = variation.sku;
      resolvedVariationId = variation.id;
      variationAttrs = variation.attributes.map((a) => ({
        attribute: a.name,
        value: a.option,
      }));
    }

    const itemKey = `${product.id}:${resolvedVariationId || 0}`;
    const existing = cart.items.find((i) => i.key === itemKey);
    if (existing) {
      existing.quantity = Math.min(25, existing.quantity + qty);
    } else {
      cart.items.push({
        key: itemKey,
        id: product.id,
        variation_id: resolvedVariationId,
        name: product.name,
        slug: product.slug,
        sku,
        quantity: qty,
        variation: variationAttrs,
        image: product.images[0]?.src || '',
        price: unitPrice,
        line_subtotal: String(Number(unitPrice) * qty),
        line_total: String(Number(unitPrice) * qty),
        stock_status: 'instock',
      });
    }

    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const targetId = input.variationId || input.productId;
  const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, 'cart/add-item', {
    id: targetId,
    quantity: qty,
  });

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

async function mutateStoreApiCart(
  cartToken: string | undefined,
  endpoint: string,
  body: unknown
): Promise<{ data: StoreApiCartRaw; cartToken: string | null }> {
  let token = cartToken;
  let nonce = getCachedStoreApiNonce(token);
  if (!token || !nonce) {
    const initial = await wooStoreApiRequest<StoreApiCartRaw>('cart', { cartToken: token });
    token = initial.cartToken || token;
    nonce = initial.nonce || undefined;
  }

  try {
    const res = await wooStoreApiRequest<StoreApiCartRaw>(endpoint, {
      method: 'POST',
      cartToken: token,
      nonce,
      body,
    });
    return { data: res.data, cartToken: res.cartToken || token || null };
  } catch (err) {
    if (err instanceof UpstreamApiError && (err.statusCode === 401 || err.statusCode === 403)) {
      invalidateCachedStoreApiNonce(token);
      const fresh = await wooStoreApiRequest<StoreApiCartRaw>('cart', { cartToken: token });
      const res = await wooStoreApiRequest<StoreApiCartRaw>(endpoint, {
        method: 'POST',
        cartToken: fresh.cartToken || token,
        nonce: fresh.nonce || undefined,
        body,
      });
      return { data: res.data, cartToken: res.cartToken || fresh.cartToken || token || null };
    }
    throw err;
  }
}

export async function updateCartItemQuantity(
  cartToken: string | undefined,
  key: string,
  quantity: number
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const cleanKey = sanitizePlainText(key, 120);
  const qty = Math.max(0, Math.min(25, Math.round(Number(quantity))));

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    if (qty === 0) {
      cart.items = cart.items.filter((i) => i.key !== cleanKey);
    } else {
      const target = cart.items.find((i) => i.key === cleanKey);
      if (target) target.quantity = qty;
    }
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const endpoint = qty === 0 ? 'cart/remove-item' : 'cart/update-item';
  const body = qty === 0 ? { key: cleanKey } : { key: cleanKey, quantity: qty };

  const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, endpoint, body);

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

export async function applyCouponToCart(
  cartToken: string | undefined,
  code: string
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const cleanCode = sanitizePlainText(code, 50).toUpperCase();
  if (!cleanCode) throw new Error('Please enter a coupon code.');

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    if (cleanCode !== 'WELCOME10') {
      throw new Error('Coupon code is invalid.');
    }
    if (!cart.coupons.some((c) => c.code === cleanCode)) {
      cart.coupons.push({
        code: cleanCode,
        discount_type: 'percent',
        discount_amount: '0',
      });
    }
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, 'cart/apply-coupon', {
    code: cleanCode,
  });

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

export async function removeCouponFromCart(
  cartToken: string | undefined,
  code: string
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const cleanCode = sanitizePlainText(code, 50).toUpperCase();

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    cart.coupons = cart.coupons.filter((c) => c.code.toUpperCase() !== cleanCode);
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, 'cart/remove-coupon', {
    code: cleanCode,
  });

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

export async function selectCartShippingRate(
  cartToken: string | undefined,
  rateId: string
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const cleanRateId = sanitizePlainText(rateId, 80);

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    cart.selected_shipping_rate = cleanRateId;
    cart.shipping_rates = cart.shipping_rates.map((r) => ({
      ...r,
      selected: r.rate_id === cleanRateId,
    }));
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const { data, cartToken: nextToken } = await mutateStoreApiCart(
    cartToken,
    'cart/select-shipping-rate',
    { package_id: 0, rate_id: cleanRateId }
  );

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

const NIGERIA_STATE_TO_WOO_CODE: Record<string, string> = {
  lagos: 'LA',
  la: 'LA',
  abuja: 'FC',
  fct: 'FC',
  fc: 'FC',
  rivers: 'RI',
  'port harcourt': 'RI',
  ri: 'RI',
  oyo: 'OY',
  ibadan: 'OY',
  oy: 'OY',
  ogun: 'OG',
  abeokuta: 'OG',
  og: 'OG',
  enugu: 'EN',
  en: 'EN',
  edo: 'ED',
  benin: 'ED',
  ed: 'ED',
  delta: 'DE',
  asaba: 'DE',
  de: 'DE',
  anambra: 'AN',
  awka: 'AN',
  an: 'AN',
  abia: 'AB',
  umuahia: 'AB',
  ab: 'AB',
  imo: 'IM',
  owerri: 'IM',
  im: 'IM',
  osun: 'OS',
  os: 'OS',
  ondo: 'ON',
  on: 'ON',
  ekiti: 'EK',
  ek: 'EK',
  kwara: 'KW',
  ilorin: 'KW',
  kw: 'KW',
  kano: 'KN',
  kn: 'KN',
  kaduna: 'KD',
  kd: 'KD',
  'akwa ibom': 'AK',
  uyo: 'AK',
  ak: 'AK',
  'cross river': 'CR',
  calabar: 'CR',
  cr: 'CR',
  plateau: 'PL',
  jos: 'PL',
  pl: 'PL',
  niger: 'NI',
  minna: 'NI',
  ni: 'NI',
};

export function resolveWooStateCode(country: string, rawState: string): string {
  const clean = sanitizePlainText(rawState, 100);
  if (country.toUpperCase() !== 'NG' || !clean) return clean;
  const key = clean.toLowerCase();
  if (NIGERIA_STATE_TO_WOO_CODE[key]) return NIGERIA_STATE_TO_WOO_CODE[key];
  for (const [name, code] of Object.entries(NIGERIA_STATE_TO_WOO_CODE)) {
    if (name.length > 2 && key.includes(name)) return code;
  }
  return clean;
}

export async function updateCartCustomer(
  cartToken: string | undefined,
  address: Partial<CustomerAddress>
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    devCartAddressStore.set(token, {
      country: sanitizePlainText(address.country || 'NG', 10).toUpperCase() || 'NG',
      state: sanitizePlainText(address.state || '', 80),
    });
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  const countryCode = sanitizePlainText(address.country || 'NG', 10).toUpperCase() || 'NG';
  const normalizedState = resolveWooStateCode(countryCode, address.state || '');
  const postcodeFallback =
    sanitizePlainText(address.postcode || '', 30) ||
    (countryCode === 'GB'
      ? 'SW1A 1AA'
      : countryCode === 'US'
        ? '10001'
        : countryCode === 'CA'
          ? 'M5V 2T6'
          : countryCode === 'FR'
            ? '75001'
            : countryCode === 'DE'
              ? '10115'
              : countryCode === 'AE'
                ? '00000'
                : '');

  const shippingPayload = {
    first_name: sanitizePlainText(address.first_name || '', 80),
    last_name: sanitizePlainText(address.last_name || '', 80),
    address_1: sanitizePlainText(address.address_1 || '', 200),
    address_2: sanitizePlainText(address.address_2 || '', 200),
    city: sanitizePlainText(address.city || '', 100),
    state: normalizedState,
    postcode: postcodeFallback,
    country: countryCode,
  };

  const { data, cartToken: nextToken } = await mutateStoreApiCart(
    cartToken,
    'cart/update-customer',
    {
      billing_address: shippingPayload,
      shipping_address: shippingPayload,
    }
  );

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

export async function clearCart(cartToken: string | undefined): Promise<{ cart: CartState; cartToken: string }> {
  if (!isWooStoreConfigured()) {
    const empty = createEmptyDevCart();
    if (cartToken) devCartStore.set(cartToken, empty);
    return { cart: empty, cartToken: cartToken || `dev-cart-${crypto.randomUUID()}` };
  }
  const current = await getCart(cartToken);
  for (const item of current.cart.items) {
    await updateCartItemQuantity(current.cartToken, item.key, 0);
  }
  return getCart(current.cartToken);
}
