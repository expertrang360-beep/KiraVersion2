import crypto from 'crypto';
import { assertWooConfiguredInProd, isWooStoreConfigured, resolveWooMediaUrl } from '../config';
import { createEmptyDevCart, DEV_PRODUCTS, devCartStore } from '../devFixtures';
import {
  getCachedStoreApiNonce,
  invalidateCachedStoreApiNonce,
  isUpstreamConnectivityError,
  UpstreamApiError,
  wooStoreApiRequest,
} from '../httpClient';
import { sanitizeEmail, sanitizePlainText } from '../security';
import type {
  CartItem,
  CartState,
  CustomerAddress,
  ShippingDestination,
  ShippingPackage,
  ShippingRate,
  ShippingRatesResponse,
} from '../../src/types/commerce';
import { calculateShippingForAddress } from './shippingService';

const devCartAddressStore = new Map<string, Partial<CustomerAddress>>();

interface StoreApiRawShippingRate {
  rate_id: string;
  name: string;
  description?: string;
  delivery_time?: string;
  price: string;
  taxes?: string;
  currency_code?: string;
  currency_symbol?: string;
  currency_minor_unit?: number;
  method_id?: string;
  instance_id?: number | string;
  selected: boolean;
  meta_data?: Array<{ key?: string; value?: unknown }>;
}

export interface StoreApiCartRaw {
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
  items_weight?: number | string;
  needs_shipping?: boolean;
  has_calculated_shipping?: boolean;
  shipping_address?: Partial<CustomerAddress>;
  billing_address?: Partial<CustomerAddress>;
  coupons: Array<{
    code: string;
    discount_type: string;
    totals: { total_discount: string };
  }>;
  shipping_rates: Array<{
    package_id: number;
    name?: string;
    destination?: ShippingDestination;
    items?: Array<{ key: string; name: string; quantity: number }>;
    shipping_rates: StoreApiRawShippingRate[];
  }>;
  totals: {
    total_items: string;
    total_discount: string;
    total_shipping: string | null;
    total_tax: string;
    total_price: string;
    currency_code: string;
    currency_symbol: string;
    currency_minor_unit: number;
  };
  extensions?: Record<string, unknown>;
}

function decodeHtmlEntities(str: string): string {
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

function formatMinorUnits(rawValue: string | null | undefined, minorUnit: number): string {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return minorUnit <= 0 ? '0' : (0).toFixed(minorUnit);
  }
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) {
    return minorUnit <= 0 ? '0' : (0).toFixed(minorUnit);
  }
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

function normalizeRateDescription(rate: StoreApiRawShippingRate, cleanName: string): string | undefined {
  let candidate = rate.description ? decodeHtmlEntities(sanitizePlainText(rate.description, 220)) : '';
  if (!candidate && Array.isArray(rate.meta_data)) {
    const descMeta = rate.meta_data.find(
      (m) => String(m.key || '').toLowerCase() === 'description' && typeof m.value === 'string'
    );
    if (descMeta && typeof descMeta.value === 'string') {
      candidate = decodeHtmlEntities(sanitizePlainText(descMeta.value, 220));
    }
  }
  if (!candidate) return undefined;
  if (candidate.toLowerCase().replace(/\s+/g, ' ') === cleanName.toLowerCase().replace(/\s+/g, ' ')) {
    return undefined;
  }
  return candidate;
}

function mapStoreAddress(raw?: Partial<CustomerAddress>): CustomerAddress | undefined {
  if (!raw) return undefined;
  return {
    first_name: sanitizePlainText(raw.first_name || '', 80),
    last_name: sanitizePlainText(raw.last_name || '', 80),
    company: raw.company ? sanitizePlainText(raw.company, 100) : undefined,
    address_1: sanitizePlainText(raw.address_1 || '', 200),
    address_2: sanitizePlainText(raw.address_2 || '', 200),
    city: sanitizePlainText(raw.city || '', 100),
    state: sanitizePlainText(raw.state || '', 100),
    postcode: sanitizePlainText(raw.postcode || '', 30),
    country: sanitizePlainText(raw.country || '', 10).toUpperCase(),
    email: raw.email ? sanitizeEmail(raw.email) : undefined,
    phone: raw.phone ? sanitizePlainText(raw.phone, 40) : undefined,
  };
}

function extractFormattedWeight(
  extensions?: Record<string, unknown>,
  rawItemsWeight?: number | string
): string | undefined {
  const weightExt = extensions?.['woo-cart-weight'] as { weight?: unknown } | undefined;
  if (weightExt && typeof weightExt.weight === 'string') {
    const cleaned = sanitizePlainText(weightExt.weight, 40);
    if (cleaned && cleaned.toUpperCase() !== 'N/A' && !/^0(?:\.0+)?\s*[a-z]*$/i.test(cleaned)) {
      return cleaned;
    }
  }

  const fsExt = extensions?.['flexible-shipping'] as
    | { cart_weight?: unknown; formatted_weight?: unknown }
    | undefined;
  if (fsExt) {
    const fsWeight = fsExt.formatted_weight || fsExt.cart_weight;
    if (typeof fsWeight === 'string' && fsWeight.trim()) {
      return sanitizePlainText(fsWeight, 40);
    }
  }

  if (rawItemsWeight !== undefined && rawItemsWeight !== '') {
    const num = Number(rawItemsWeight);
    if (!isNaN(num) && num > 0) {
      return num < 1 ? `${Math.round(num * 1000)} g` : `${num.toFixed(2).replace(/\.?0+$/, '')} kg`;
    }
  }

  return undefined;
}

function extractFreeShippingNotice(extensions?: Record<string, unknown>): string | undefined {
  const fsExt = extensions?.['flexible-shipping-free-shipping-notice-block-integration'] as
    | { notice?: unknown; message?: unknown; notice_text?: unknown }
    | undefined;
  if (!fsExt) return undefined;
  const raw = fsExt.notice || fsExt.message || fsExt.notice_text;
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  return decodeHtmlEntities(sanitizePlainText(raw.replace(/<[^>]+>/g, ' '), 240)) || undefined;
}

export function mapStoreApiCart(raw: StoreApiCartRaw): CartState {
  const minor = Number(raw.totals?.currency_minor_unit ?? 2);
  const currencyCode = raw.totals?.currency_code || 'NGN';
  const currencySymbol = raw.totals?.currency_symbol || '₦';
  const rates: ShippingRate[] = [];
  const packages: ShippingPackage[] = [];
  let selectedRate: string | null = null;

  for (const pkg of raw.shipping_rates || []) {
    const pkgId = Number(pkg.package_id ?? 0);
    const pkgRates: ShippingRate[] = [];
    for (const rate of pkg.shipping_rates || []) {
      const rateMinor = Number(rate.currency_minor_unit ?? minor);
      const cleanName = decodeHtmlEntities(sanitizePlainText(rate.name, 160));
      const cleanDeliveryTime = rate.delivery_time
        ? decodeHtmlEntities(sanitizePlainText(rate.delivery_time, 80))
        : undefined;
      const mappedRate: ShippingRate = {
        rate_id: rate.rate_id,
        package_id: pkgId,
        method_id: rate.method_id ? sanitizePlainText(rate.method_id, 80) : undefined,
        instance_id: rate.instance_id,
        name: cleanName,
        description: normalizeRateDescription(rate, cleanName),
        ...(cleanDeliveryTime ? { delivery_time: cleanDeliveryTime } : {}),
        price: formatMinorUnits(rate.price, rateMinor),
        ...(rate.taxes !== undefined ? { taxes: formatMinorUnits(rate.taxes, rateMinor) } : {}),
        currency_code: rate.currency_code || currencyCode,
        currency_symbol: rate.currency_symbol || currencySymbol,
        selected: Boolean(rate.selected),
      };
      pkgRates.push(mappedRate);
      rates.push(mappedRate);
      if (mappedRate.selected) selectedRate = mappedRate.rate_id;
    }

    packages.push({
      package_id: pkgId,
      name: decodeHtmlEntities(sanitizePlainText(pkg.name || 'Shipment', 120)),
      destination: {
        address_1: sanitizePlainText(pkg.destination?.address_1 || '', 200),
        address_2: sanitizePlainText(pkg.destination?.address_2 || '', 200),
        city: sanitizePlainText(pkg.destination?.city || '', 100),
        state: sanitizePlainText(pkg.destination?.state || '', 100),
        postcode: sanitizePlainText(pkg.destination?.postcode || '', 30),
        country: sanitizePlainText(pkg.destination?.country || '', 10).toUpperCase(),
      },
      items: Array.isArray(pkg.items)
        ? pkg.items.map((it) => ({
            key: it.key,
            name: decodeHtmlEntities(sanitizePlainText(it.name, 160)),
            quantity: Number(it.quantity || 1),
          }))
        : undefined,
      rates: pkgRates,
    });
  }

  const items: CartItem[] = (raw.items || []).map((item) => ({
    key: item.key,
    id: item.id,
    name: decodeHtmlEntities(sanitizePlainText(item.name, 180)),
    slug: extractSlugFromPermalink(item.permalink, item.name),
    sku: sanitizePlainText(item.sku, 80),
    quantity: item.quantity,
    variation: (item.variation || []).map((v) => ({
      attribute: decodeHtmlEntities(sanitizePlainText(v.attribute, 80)),
      value: decodeHtmlEntities(sanitizePlainText(v.value, 80)),
    })),
    image: resolveWooMediaUrl(item.images?.[0]?.src),
    price: formatMinorUnits(item.prices?.price || '0', minor),
    line_subtotal: formatMinorUnits(item.totals?.line_subtotal || '0', minor),
    line_total: formatMinorUnits(item.totals?.line_total || '0', minor),
    stock_status: 'instock',
  }));

  const formattedWeight = extractFormattedWeight(raw.extensions, raw.items_weight);
  const freeShippingNotice = extractFreeShippingNotice(raw.extensions);
  const needsShipping =
    typeof raw.needs_shipping === 'boolean' ? raw.needs_shipping : items.length > 0;
  const hasCalculatedShipping = Boolean(raw.has_calculated_shipping);

  return {
    items,
    item_count: Number(raw.items_count || 0),
    coupons: (raw.coupons || []).map((c) => ({
      code: c.code,
      discount_type: c.discount_type,
      discount_amount: formatMinorUnits(c.totals?.total_discount || '0', minor),
    })),
    shipping_rates: rates,
    shipping_packages: packages,
    selected_shipping_rate: selectedRate,
    needs_shipping: needsShipping,
    has_calculated_shipping: hasCalculatedShipping,
    ...(raw.items_weight !== undefined && raw.items_weight !== ''
      ? { items_weight: String(raw.items_weight) }
      : {}),
    ...(formattedWeight ? { formatted_weight: formattedWeight } : {}),
    ...(freeShippingNotice ? { free_shipping_notice: freeShippingNotice } : {}),
    shipping_address: mapStoreAddress(raw.shipping_address),
    billing_address: mapStoreAddress(raw.billing_address),
    currency: {
      code: currencyCode,
      symbol: currencySymbol,
      minor_unit: minor,
    },
    totals: {
      subtotal: formatMinorUnits(raw.totals?.total_items || '0', minor),
      discount_total: formatMinorUnits(raw.totals?.total_discount || '0', minor),
      shipping_total: formatMinorUnits(raw.totals?.total_shipping, minor),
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
    package_id: 0,
    name: r.name,
    description: r.description,
    price: r.price,
    selected: r.rate_id === nextSelected,
  }));
  cart.shipping_packages = cart.items.length
    ? [
        {
          package_id: 0,
          name: 'Shipment',
          destination: {
            country: addr?.country || 'NG',
            state: addr?.state || 'Lagos',
            city: addr?.city || '',
            address_1: addr?.address_1 || '',
            postcode: addr?.postcode || '',
          },
          rates: cart.shipping_rates,
        },
      ]
    : [];
  cart.needs_shipping = cart.items.length > 0;
  cart.has_calculated_shipping = cart.items.length > 0;

  const chosenRate = cart.shipping_rates.find((r) => r.rate_id === cart.selected_shipping_rate);
  const shipping = cart.items.length > 0 && chosenRate ? Number(chosenRate.price) : 0;
  const total = Math.max(0, subtotal - discount + shipping);

  let totalWeightKg = 0;
  for (const item of cart.items) {
    const itemWeight = (item as unknown as { weight?: number | string }).weight;
    const inferred = itemWeight ? Number(itemWeight) : inferWeightKgFromName(item.name, item.id);
    totalWeightKg += (isNaN(inferred) || inferred <= 0 ? 0.45 : inferred) * item.quantity;
  }
  if (cart.items.length > 0 && totalWeightKg > 0) {
    cart.items_weight = String(totalWeightKg);
    cart.formatted_weight =
      totalWeightKg < 1
        ? `${Math.round(totalWeightKg * 1000)} g`
        : `${totalWeightKg.toFixed(2).replace(/\.?0+$/, '')} kg`;
  } else {
    cart.items_weight = undefined;
    cart.formatted_weight = undefined;
  }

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

function inferWeightKgFromName(name: string, productId?: number): number {
  const fromCatalog = productId ? DEV_PRODUCTS.find((p) => p.id === productId)?.weight : undefined;
  if (fromCatalog) {
    const n = Number(fromCatalog);
    if (!isNaN(n) && n > 0) return n;
  }
  const kgMatch = name.match(/(\d+(?:\.\d+)?)\s*kg\b/i);
  if (kgMatch) return Number(kgMatch[1]);
  const gramMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:gram|grams|g)\b/i);
  if (gramMatch) return Number(gramMatch[1]) / 1000;
  const literMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:liter|litre|liters|litres|l)\b/i);
  if (literMatch) return Number(literMatch[1]);
  const mlMatch = name.match(/(\d+(?:\.\d+)?)\s*ml\b/i);
  if (mlMatch) return Number(mlMatch[1]) / 1000;
  return 0.45;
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

export function buildShippingRatesResponse(cart: CartState, cartToken: string): ShippingRatesResponse {
  const needsShipping =
    cart.items.length === 0
      ? false
      : typeof cart.needs_shipping === 'boolean'
        ? cart.needs_shipping
        : true;
  const hasCalculatedShipping = Boolean(cart.has_calculated_shipping);
  const packages = cart.shipping_packages || [];
  const rates = cart.shipping_rates || [];
  const destination: ShippingDestination =
    packages[0]?.destination ||
    (cart.shipping_address
      ? {
          address_1: cart.shipping_address.address_1,
          address_2: cart.shipping_address.address_2,
          city: cart.shipping_address.city,
          state: cart.shipping_address.state,
          postcode: cart.shipping_address.postcode,
          country: cart.shipping_address.country,
        }
      : {});

  let unavailableReason: string | undefined;
  if (needsShipping && rates.length === 0) {
    if (!destination.country && !cart.shipping_address?.country) {
      unavailableReason = 'Enter your delivery address to calculate shipping methods.';
    } else {
      unavailableReason =
        'No shipping methods are currently available for this delivery destination. Please check your country and state or contact support.';
    }
  }

  return {
    cart,
    cartToken,
    needsShipping,
    hasCalculatedShipping,
    shippingPackages: packages,
    rates,
    selectedRateId: cart.selected_shipping_rate,
    destination,
    formattedWeight: cart.formatted_weight,
    freeShippingNotice: cart.free_shipping_notice,
    unavailableReason,
  };
}

export async function getCart(
  cartToken?: string,
  options?: { timeoutMs?: number; skipCircuitBreaker?: boolean; allowFallback?: boolean }
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  try {
    const { data, cartToken: nextToken } = await wooStoreApiRequest<StoreApiCartRaw>('cart', {
      cartToken,
      timeoutMs: options?.timeoutMs ?? 6500,
      skipCircuitBreaker: options?.skipCircuitBreaker,
    });
    return {
      cart: mapStoreApiCart(data),
      cartToken: nextToken || cartToken || '',
    };
  } catch (err) {
    if (options?.allowFallback !== false && isUpstreamConnectivityError(err)) {
      const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
      return { cart: recalculateDevCart(cart, token), cartToken: token };
    }
    throw err;
  }
}

function addLocalCartItem(
  cartToken: string | undefined,
  input: { productId: number; variationId?: number; quantity: number }
): { cart: CartState; cartToken: string } {
  const qty = Math.max(1, Math.min(25, Math.round(Number(input.quantity || 1))));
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

export async function addCartItem(
  cartToken: string | undefined,
  input: { productId: number; variationId?: number; quantity: number }
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const qty = Math.max(1, Math.min(25, Math.round(Number(input.quantity || 1))));

  if (!isWooStoreConfigured()) {
    return addLocalCartItem(cartToken, input);
  }

  try {
    const targetId = input.variationId || input.productId;
    const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, 'cart/add-item', {
      id: targetId,
      quantity: qty,
    });

    return {
      cart: mapStoreApiCart(data),
      cartToken: nextToken || cartToken || '',
    };
  } catch (err) {
    if (isUpstreamConnectivityError(err)) {
      return addLocalCartItem(cartToken, input);
    }
    throw err;
  }
}

async function mutateStoreApiCart(
  cartToken: string | undefined,
  endpoint: string,
  body: unknown,
  options?: { timeoutMs?: number; skipCircuitBreaker?: boolean }
): Promise<{ data: StoreApiCartRaw; cartToken: string | null }> {
  const timeoutMs = options?.timeoutMs ?? 15000;
  const skipCircuitBreaker = options?.skipCircuitBreaker ?? true;
  let token = cartToken;
  let nonce = getCachedStoreApiNonce(token);
  if (!token || !nonce) {
    const initial = await wooStoreApiRequest<StoreApiCartRaw>('cart', {
      cartToken: token,
      timeoutMs,
      skipCircuitBreaker,
    });
    token = initial.cartToken || token;
    nonce = initial.nonce || undefined;
  }

  try {
    const res = await wooStoreApiRequest<StoreApiCartRaw>(endpoint, {
      method: 'POST',
      cartToken: token,
      nonce,
      body,
      timeoutMs,
      skipCircuitBreaker,
    });
    return { data: res.data, cartToken: res.cartToken || token || null };
  } catch (err) {
    if (err instanceof UpstreamApiError && (err.statusCode === 401 || err.statusCode === 403)) {
      invalidateCachedStoreApiNonce(token);
      const fresh = await wooStoreApiRequest<StoreApiCartRaw>('cart', {
        cartToken: token,
        timeoutMs,
        skipCircuitBreaker,
      });
      const res = await wooStoreApiRequest<StoreApiCartRaw>(endpoint, {
        method: 'POST',
        cartToken: fresh.cartToken || token,
        nonce: fresh.nonce || undefined,
        body,
        timeoutMs,
        skipCircuitBreaker,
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

  const updateLocal = () => {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    if (qty === 0) {
      cart.items = cart.items.filter((i) => i.key !== cleanKey);
    } else {
      const target = cart.items.find((i) => i.key === cleanKey);
      if (target) target.quantity = qty;
    }
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  };

  if (!isWooStoreConfigured()) {
    return updateLocal();
  }

  const endpoint = qty === 0 ? 'cart/remove-item' : 'cart/update-item';
  const body = qty === 0 ? { key: cleanKey } : { key: cleanKey, quantity: qty };

  try {
    const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, endpoint, body);

    return {
      cart: mapStoreApiCart(data),
      cartToken: nextToken || cartToken || '',
    };
  } catch (err) {
    if (isUpstreamConnectivityError(err)) {
      return updateLocal();
    }
    throw err;
  }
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

  const removeLocal = () => {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    cart.coupons = cart.coupons.filter((c) => c.code.toUpperCase() !== cleanCode);
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  };

  if (!isWooStoreConfigured()) {
    return removeLocal();
  }

  try {
    const { data, cartToken: nextToken } = await mutateStoreApiCart(cartToken, 'cart/remove-coupon', {
      code: cleanCode,
    });

    return {
      cart: mapStoreApiCart(data),
      cartToken: nextToken || cartToken || '',
    };
  } catch (err) {
    if (isUpstreamConnectivityError(err)) {
      return removeLocal();
    }
    throw err;
  }
}

export async function selectCartShippingRate(
  cartToken: string | undefined,
  rateId: string,
  packageId?: number
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();
  const cleanRateId = sanitizePlainText(rateId, 120);
  if (!cleanRateId) {
    throw new UpstreamApiError('Please select a valid shipping method.', 400, 'VALIDATION_ERROR');
  }

  if (!isWooStoreConfigured()) {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    if (!cart.shipping_rates.some((r) => r.rate_id === cleanRateId)) {
      throw new UpstreamApiError(
        'Selected shipping method is not available for your current cart.',
        400,
        'INVALID_SHIPPING_RATE'
      );
    }
    cart.selected_shipping_rate = cleanRateId;
    cart.shipping_rates = cart.shipping_rates.map((r) => ({
      ...r,
      selected: r.rate_id === cleanRateId,
    }));
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  }

  // Resolve package_id from current cart if not explicitly passed
  let resolvedPackageId = typeof packageId === 'number' && Number.isInteger(packageId) ? packageId : 0;
  if (packageId === undefined) {
    const current = await getCart(cartToken);
    const pkgMatch = (current.cart.shipping_packages || []).find((p) =>
      p.rates.some((r) => r.rate_id === cleanRateId)
    );
    if (pkgMatch) {
      resolvedPackageId = pkgMatch.package_id;
    } else if (current.cart.shipping_rates.length > 0 && !current.cart.shipping_rates.some((r) => r.rate_id === cleanRateId)) {
      throw new UpstreamApiError(
        'The selected shipping method is no longer available for your delivery address.',
        400,
        'INVALID_SHIPPING_RATE'
      );
    }
    cartToken = current.cartToken || cartToken;
  }

  const { data, cartToken: nextToken } = await mutateStoreApiCart(
    cartToken,
    'cart/select-shipping-rate',
    { package_id: resolvedPackageId, rate_id: cleanRateId }
  );

  return {
    cart: mapStoreApiCart(data),
    cartToken: nextToken || cartToken || '',
  };
}

const NIGERIA_STATE_TO_WOO_CODE: Record<string, string> = {
  abia: 'AB',
  umuahia: 'AB',
  ab: 'AB',
  adamawa: 'AD',
  yola: 'AD',
  ad: 'AD',
  'akwa ibom': 'AK',
  uyo: 'AK',
  ak: 'AK',
  anambra: 'AN',
  awka: 'AN',
  onitsha: 'AN',
  an: 'AN',
  bauchi: 'BA',
  ba: 'BA',
  bayelsa: 'BY',
  yenagoa: 'BY',
  by: 'BY',
  benue: 'BE',
  makurdi: 'BE',
  be: 'BE',
  borno: 'BO',
  maiduguri: 'BO',
  bo: 'BO',
  'cross river': 'CR',
  calabar: 'CR',
  cr: 'CR',
  delta: 'DE',
  asaba: 'DE',
  warri: 'DE',
  de: 'DE',
  ebonyi: 'EB',
  abakaliki: 'EB',
  eb: 'EB',
  edo: 'ED',
  benin: 'ED',
  ed: 'ED',
  ekiti: 'EK',
  'ado ekiti': 'EK',
  ek: 'EK',
  enugu: 'EN',
  en: 'EN',
  abuja: 'FC',
  fct: 'FC',
  'fct (abuja)': 'FC',
  'federal capital territory': 'FC',
  fc: 'FC',
  gombe: 'GO',
  go: 'GO',
  imo: 'IM',
  owerri: 'IM',
  im: 'IM',
  jigawa: 'JI',
  dutse: 'JI',
  ji: 'JI',
  kaduna: 'KD',
  kd: 'KD',
  kano: 'KN',
  kn: 'KN',
  katsina: 'KT',
  kt: 'KT',
  kebbi: 'KE',
  birnin: 'KE',
  ke: 'KE',
  kogi: 'KO',
  lokoja: 'KO',
  ko: 'KO',
  kwara: 'KW',
  ilorin: 'KW',
  kw: 'KW',
  lagos: 'LA',
  ikeja: 'LA',
  lekki: 'LA',
  vi: 'LA',
  la: 'LA',
  nasarawa: 'NA',
  lafia: 'NA',
  na: 'NA',
  niger: 'NI',
  minna: 'NI',
  ni: 'NI',
  ogun: 'OG',
  abeokuta: 'OG',
  og: 'OG',
  ondo: 'ON',
  akure: 'ON',
  on: 'ON',
  osun: 'OS',
  osogbo: 'OS',
  os: 'OS',
  oyo: 'OY',
  ibadan: 'OY',
  oy: 'OY',
  plateau: 'PL',
  jos: 'PL',
  pl: 'PL',
  rivers: 'RI',
  'port harcourt': 'RI',
  ri: 'RI',
  sokoto: 'SO',
  so: 'SO',
  taraba: 'TA',
  jalingo: 'TA',
  ta: 'TA',
  yobe: 'YO',
  damaturu: 'YO',
  yo: 'YO',
  zamfara: 'ZA',
  gusau: 'ZA',
  za: 'ZA',
};

export function resolveWooStateCode(country: string, rawState: string): string {
  const clean = sanitizePlainText(rawState, 100);
  if (country.toUpperCase() !== 'NG' || !clean) return clean;
  const key = clean.toLowerCase().trim();
  if (NIGERIA_STATE_TO_WOO_CODE[key]) return NIGERIA_STATE_TO_WOO_CODE[key];
  for (const [name, code] of Object.entries(NIGERIA_STATE_TO_WOO_CODE)) {
    if (name.length > 2 && key.includes(name)) return code;
  }
  return clean;
}

export type UpdateCartCustomerInput =
  | Partial<CustomerAddress>
  | {
      billing?: Partial<CustomerAddress>;
      shipping?: Partial<CustomerAddress>;
    };

function buildSanitizedStoreAddress(addr: Partial<CustomerAddress>, fallbackCountry = 'NG') {
  const countryCode = sanitizePlainText(addr.country || fallbackCountry, 10).toUpperCase() || fallbackCountry;
  const normalizedState = resolveWooStateCode(countryCode, addr.state ?? '');
  const payload: Record<string, string> = {
    country: countryCode,
    state: normalizedState,
  };
  if (addr.first_name !== undefined) payload.first_name = sanitizePlainText(addr.first_name, 80);
  if (addr.last_name !== undefined) payload.last_name = sanitizePlainText(addr.last_name, 80);
  if (addr.address_1 !== undefined) payload.address_1 = sanitizePlainText(addr.address_1, 200);
  if (addr.address_2 !== undefined) payload.address_2 = sanitizePlainText(addr.address_2, 200);
  if (addr.city !== undefined) payload.city = sanitizePlainText(addr.city, 100);
  if (addr.postcode !== undefined) payload.postcode = sanitizePlainText(addr.postcode, 30);
  if (addr.email) payload.email = sanitizeEmail(addr.email);
  if (addr.phone) payload.phone = sanitizePlainText(addr.phone, 40);
  return payload;
}

export async function updateCartCustomer(
  cartToken: string | undefined,
  input: UpdateCartCustomerInput
): Promise<{ cart: CartState; cartToken: string }> {
  assertWooConfiguredInProd();

  const hasSplitAddresses =
    typeof input === 'object' &&
    input !== null &&
    ('shipping' in input || 'billing' in input);

  const shippingInput = hasSplitAddresses
    ? (input as { shipping?: Partial<CustomerAddress>; billing?: Partial<CustomerAddress> }).shipping ||
      (input as { billing?: Partial<CustomerAddress> }).billing ||
      {}
    : (input as Partial<CustomerAddress>);
  const billingInput = hasSplitAddresses
    ? (input as { billing?: Partial<CustomerAddress> }).billing
    : undefined;

  const updateLocalCustomer = () => {
    const { cart, cartToken: token } = getOrCreateDevCart(cartToken);
    devCartAddressStore.set(token, {
      country: sanitizePlainText(shippingInput.country || 'NG', 10).toUpperCase() || 'NG',
      state: sanitizePlainText(shippingInput.state || '', 80),
      city: sanitizePlainText(shippingInput.city || '', 100),
      address_1: sanitizePlainText(shippingInput.address_1 || '', 200),
      postcode: sanitizePlainText(shippingInput.postcode || '', 30),
    });
    return { cart: recalculateDevCart(cart, token), cartToken: token };
  };

  if (!isWooStoreConfigured()) {
    return updateLocalCustomer();
  }

  const shippingPayload = buildSanitizedStoreAddress(shippingInput, 'NG');
  const bodyPayload: Record<string, unknown> = {
    shipping_address: shippingPayload,
  };
  if (billingInput) {
    bodyPayload.billing_address = buildSanitizedStoreAddress(
      billingInput,
      shippingPayload.country || 'NG'
    );
  }

  try {
    const { data, cartToken: nextToken } = await mutateStoreApiCart(
      cartToken,
      'cart/update-customer',
      bodyPayload
    );

    return {
      cart: mapStoreApiCart(data),
      cartToken: nextToken || cartToken || '',
    };
  } catch (err) {
    if (isUpstreamConnectivityError(err)) {
      return updateLocalCustomer();
    }
    throw err;
  }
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
