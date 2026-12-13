import {
  assertWooConfiguredInProd,
  getServerConfig,
  isDevFixtureMode,
  isWooRestConfigured,
  resolveWooMediaUrl,
} from '../config';
import { devOrdersStore } from '../devFixtures';
import { fetchWithTimeout, isWooRestAuthOrPermissionError, UpstreamApiError, wooRestRequest } from '../httpClient';
import {
  sanitizeEmail,
  sanitizePlainText,
  timingSafeStringMatch,
  verifyOrderAccessToken,
} from '../security';
import type {
  CustomerAddress,
  CustomerDownload,
  OrderDownloadItem,
  OrderNote,
  OrderRecord,
  PaginatedOrdersResult,
  PaymentGatewayInfo,
} from '../../src/types/commerce';
import { getConfiguredPaymentMethod, initiateNombaPayment, inspectPaymentGateways } from './paymentService';

const storefrontOrderLedger = new Map<number, OrderRecord>();

export interface WooRawOrder {
  id: number;
  number: string;
  order_key?: string;
  status: string;
  needs_payment?: boolean;
  currency: string;
  currency_symbol: string;
  date_created: string;
  total: string;
  discount_total: string;
  shipping_total: string;
  total_tax: string;
  payment_method: string;
  payment_method_title: string;
  transaction_id: string;
  customer_id: number;
  customer_note?: string;
  billing: CustomerAddress;
  shipping: CustomerAddress;
  line_items: Array<{
    id: number;
    name: string;
    product_id: number;
    variation_id: number;
    quantity: number;
    sku: string;
    subtotal?: string;
    total: string;
    price: number;
    image?: { src?: string };
  }>;
  shipping_lines?: Array<{
    id?: number;
    method_id: string;
    method_title: string;
    total: string;
  }>;
  meta_data?: Array<{ id?: number; key: string; value: unknown }>;
}

interface WooRawOrderNote {
  id: number;
  date_created: string;
  note: string;
  customer_note: boolean;
  author?: string;
}

interface WooRawDownload {
  download_id: string;
  download_url: string;
  product_id: number;
  product_name: string;
  download_name: string;
  order_id: number;
  order_key?: string;
  downloads_remaining: string;
  access_expires: string;
  file?: {
    name?: string;
    file?: string;
  };
}

function isOrderPayableStatus(status: string, needsPayment?: boolean): boolean {
  if (typeof needsPayment === 'boolean') return needsPayment;
  const s = (status || '').toLowerCase();
  return s === 'pending' || s === 'failed';
}

function extractOrderWeight(
  metaData?: Array<{ key: string; value: unknown }>
): { total_weight?: string; formatted_weight?: string } {
  if (!Array.isArray(metaData)) return {};
  const weightKeys = ['_cart_weight', '_order_weight', 'cart_weight', 'order_weight', 'weight'];
  for (const key of weightKeys) {
    const entry = metaData.find((m) => String(m.key || '').toLowerCase() === key);
    if (!entry || entry.value === undefined || entry.value === null) continue;
    const rawStr = sanitizePlainText(String(entry.value), 40);
    if (!rawStr) continue;
    const numeric = Number(rawStr);
    if (!isNaN(numeric) && numeric > 0) {
      const formatted =
        numeric < 1 ? `${Math.round(numeric * 1000)} g` : `${numeric.toFixed(2).replace(/\.?0+$/, '')} kg`;
      return { total_weight: String(numeric), formatted_weight: formatted };
    }
    if (!/^0(?:\.0+)?\s*[a-z]*$/i.test(rawStr) && rawStr.toUpperCase() !== 'N/A') {
      return { total_weight: rawStr, formatted_weight: rawStr };
    }
  }
  return {};
}

const CURRENCY_SYMBOL_FALLBACKS: Record<string, string> = {
  NGN: '₦',
  USD: '$',
  GBP: '£',
  EUR: '€',
  CAD: 'CA$',
  GHS: 'GH₵',
  XAF: 'FCFA',
};

export function mapOrder(raw: WooRawOrder): OrderRecord {
  const subtotalNum = raw.line_items.reduce(
    (sum, li) => sum + Number(li.subtotal ?? li.total ?? 0),
    0
  );
  const needsPayment = isOrderPayableStatus(raw.status, raw.needs_payment);
  const orderWeight = extractOrderWeight(raw.meta_data);
  const currencyCode = (raw.currency || 'NGN').toUpperCase();
  const currencySymbol = raw.currency_symbol || CURRENCY_SYMBOL_FALLBACKS[currencyCode] || '₦';
  return {
    id: raw.id,
    number: raw.number || String(raw.id),
    order_key: raw.order_key,
    customer_id: raw.customer_id,
    status: raw.status,
    needs_payment: needsPayment,
    currency: currencyCode,
    currency_symbol: currencySymbol,
    date_created: raw.date_created,
    total: raw.total,
    subtotal: String(subtotalNum),
    discount_total: raw.discount_total || '0',
    shipping_total: raw.shipping_total || '0',
    total_tax: raw.total_tax || '0',
    payment_method: raw.payment_method,
    payment_method_title: raw.payment_method_title,
    transaction_id: raw.transaction_id || '',
    customer_note: raw.customer_note,
    billing: raw.billing,
    shipping: raw.shipping,
    line_items: raw.line_items.map((li) => ({
      id: li.id,
      name: li.name,
      product_id: li.product_id,
      variation_id: li.variation_id,
      quantity: li.quantity,
      sku: li.sku,
      total: li.total,
      price: li.price,
      image: resolveWooMediaUrl(li.image?.src),
    })),
    shipping_lines: Array.isArray(raw.shipping_lines)
      ? raw.shipping_lines.map((sl) => ({
          id: sl.id,
          method_id: sanitizePlainText(sl.method_id || '', 80),
          method_title: sanitizePlainText(sl.method_title || 'Shipping', 160),
          total: String(sl.total || '0'),
        }))
      : [],
    ...orderWeight,
  };
}

export async function listCustomerOrders(
  customerId: number,
  options: {
    page?: number;
    perPage?: number;
    status?: string;
    search?: string;
  } = {}
): Promise<PaginatedOrdersResult> {
  assertWooConfiguredInProd();
  const page = Math.max(1, Number(options.page || 1));
  const perPage = Math.max(1, Math.min(50, Number(options.perPage || 10)));
  const statusFilter = sanitizePlainText(options.status || '', 30).toLowerCase();
  const searchTerm = sanitizePlainText(options.search || '', 100).toLowerCase();

  const listFromLedger = (): PaginatedOrdersResult => {
    const merged = new Map<number, OrderRecord>();
    for (const order of devOrdersStore.values()) {
      const ownerId = order.customer_id ?? (order as OrderRecord & { customerId?: number }).customerId;
      if (ownerId === customerId) merged.set(order.id, order);
    }
    for (const order of storefrontOrderLedger.values()) {
      const ownerId = order.customer_id ?? (order as OrderRecord & { customerId?: number }).customerId;
      if (ownerId === customerId) merged.set(order.id, order);
    }

    let list = Array.from(merged.values()).sort(
      (a, b) => new Date(b.date_created).getTime() - new Date(a.date_created).getTime()
    );

    if (statusFilter && statusFilter !== 'all') {
      list = list.filter((o) => o.status.toLowerCase() === statusFilter);
    }
    if (searchTerm) {
      list = list.filter((o) => {
        const matchesNum = String(o.number || o.id).toLowerCase().includes(searchTerm);
        const matchesItem = o.line_items.some((li) => li.name.toLowerCase().includes(searchTerm));
        return matchesNum || matchesItem;
      });
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * perPage;
    return {
      orders: list.slice(start, start + perPage),
      total,
      totalPages,
      page: safePage,
      perPage,
    };
  };

  if (isDevFixtureMode()) {
    return listFromLedger();
  }

  try {
    const { data, headers } = await wooRestRequest<WooRawOrder[]>('orders', {
      query: {
        customer: customerId,
        page,
        per_page: perPage,
        orderby: 'date',
        order: 'desc',
        status: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
        search: searchTerm || undefined,
      },
    });

    const total = Number(headers.get('x-wp-total') || data.length);
    const totalPages = Math.max(1, Number(headers.get('x-wp-totalpages') || 1));

    return {
      orders: data.map(mapOrder),
      total,
      totalPages,
      page,
      perPage,
    };
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err)) {
      return listFromLedger();
    }
    throw err;
  }
}

async function fetchCustomerVisibleNotes(orderId: number): Promise<OrderNote[]> {
  if (!isWooRestConfigured()) return [];
  try {
    const { data } = await wooRestRequest<WooRawOrderNote[]>(`orders/${orderId}/notes`, {
      query: { type: 'customer' },
    });
    return (data || [])
      .filter((n) => n.customer_note === true)
      .map((n) => ({
        id: n.id,
        date_created: n.date_created,
        note: sanitizePlainText(n.note.replace(/<[^>]+>/g, ' '), 2000),
        customer_note: true,
        author: sanitizePlainText(n.author || 'Store Concierge', 80),
      }));
  } catch {
    return [];
  }
}

async function fetchCustomerDownloadsRaw(customerId: number): Promise<WooRawDownload[]> {
  if (!isWooRestConfigured() || !customerId) return [];
  try {
    const { data } = await wooRestRequest<WooRawDownload[]>(`customers/${customerId}/downloads`);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function listCustomerDownloads(customerId: number): Promise<CustomerDownload[]> {
  assertWooConfiguredInProd();
  if (isDevFixtureMode()) {
    return [];
  }
  const raw = await fetchCustomerDownloadsRaw(customerId);
  return raw.map((d) => ({
    download_id: String(d.download_id),
    product_id: Number(d.product_id),
    product_name: sanitizePlainText(d.product_name, 200),
    download_name: sanitizePlainText(d.download_name || d.file?.name || 'Digital File', 200),
    order_id: Number(d.order_id),
    downloads_remaining: String(d.downloads_remaining ?? 'unlimited'),
    access_expires: d.access_expires || 'never',
    file_name: sanitizePlainText(d.file?.name || '', 200) || undefined,
  }));
}

export async function resolveAuthorizedCustomerDownload(
  customerId: number,
  downloadId: string,
  orderId?: number
): Promise<{
  downloadName: string;
  fileName: string;
  upstreamResponse: Awaited<ReturnType<typeof fetchWithTimeout>>;
}> {
  assertWooConfiguredInProd();
  const cleanDownloadId = sanitizePlainText(downloadId, 160);
  if (!cleanDownloadId) {
    throw new UpstreamApiError('Invalid download identifier.', 400, 'VALIDATION_ERROR');
  }
  if (isDevFixtureMode()) {
    throw new UpstreamApiError('Downloadable file not found for this account.', 404, 'DOWNLOAD_NOT_FOUND');
  }

  const rawDownloads = await fetchCustomerDownloadsRaw(customerId);
  const matched = rawDownloads.find(
    (d) =>
      String(d.download_id) === cleanDownloadId &&
      (!orderId || Number(d.order_id) === Number(orderId))
  );

  if (!matched || !matched.download_url) {
    throw new UpstreamApiError(
      'You are not authorized to access this downloadable item.',
      403,
      'DOWNLOAD_FORBIDDEN'
    );
  }

  if (matched.downloads_remaining !== 'unlimited' && matched.downloads_remaining !== '') {
    const remaining = Number(matched.downloads_remaining);
    if (Number.isFinite(remaining) && remaining <= 0) {
      throw new UpstreamApiError('Download limit reached for this item.', 403, 'DOWNLOAD_EXHAUSTED');
    }
  }

  if (matched.access_expires && matched.access_expires !== 'never') {
    const expiresAt = new Date(matched.access_expires).getTime();
    if (!Number.isNaN(expiresAt) && expiresAt < Date.now()) {
      throw new UpstreamApiError('Download access has expired for this item.', 403, 'DOWNLOAD_EXPIRED');
    }
  }

  const downloadUrl = resolveWooMediaUrl(matched.download_url);
  const upstreamResponse = await fetchWithTimeout(downloadUrl, {
    method: 'GET',
    headers: { Accept: '*/*' },
  });

  if (!upstreamResponse.ok) {
    throw new UpstreamApiError('Unable to retrieve the downloadable file from storage.', 502, 'DOWNLOAD_FAILED');
  }

  const rawName = matched.file?.name || matched.download_name || 'kira-secret-download';
  const safeFileName = rawName.replace(/[^a-zA-Z0-9._-]+/g, '_');

  return {
    downloadName: matched.download_name,
    fileName: safeFileName,
    upstreamResponse,
  };
}

export async function getCustomerOrderDetail(
  orderId: number,
  customerId: number
): Promise<OrderRecord> {
  assertWooConfiguredInProd();

  const detailFromLedger = (): OrderRecord => {
    const order = (devOrdersStore.get(orderId) || storefrontOrderLedger.get(orderId)) as
      | (OrderRecord & { customerId?: number })
      | undefined;
    const ownerId = order?.customer_id ?? order?.customerId;
    if (!order || ownerId !== customerId) {
      throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }
    return {
      ...order,
      needs_payment: isOrderPayableStatus(order.status, order.needs_payment),
    };
  };

  if (isDevFixtureMode()) {
    return detailFromLedger();
  }

  try {
    const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`);
    if (data.customer_id !== customerId) {
      throw new UpstreamApiError('You are not authorized to view this order.', 403, 'FORBIDDEN');
    }

    const mapped = mapOrder(data);
    const [notes, rawDownloads] = await Promise.all([
      fetchCustomerVisibleNotes(orderId),
      fetchCustomerDownloadsRaw(customerId),
    ]);

    const orderDownloads: OrderDownloadItem[] = rawDownloads
      .filter((d) => Number(d.order_id) === orderId)
      .map((d) => ({
        download_id: String(d.download_id),
        download_name: sanitizePlainText(d.download_name || d.file?.name || 'Digital File', 200),
        product_id: Number(d.product_id),
        product_name: sanitizePlainText(d.product_name, 200),
        downloads_remaining: String(d.downloads_remaining ?? 'unlimited'),
        access_expires: d.access_expires || 'never',
        order_id: Number(d.order_id),
      }));

    return {
      ...mapped,
      notes,
      downloads: orderDownloads,
    };
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err)) {
      return detailFromLedger();
    }
    throw err;
  }
}

export async function getAuthorizedOrderForCheckout(
  orderId: number,
  auth: { customerId?: number; orderKey?: string }
): Promise<OrderRecord> {
  assertWooConfiguredInProd();
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new UpstreamApiError('Invalid order identifier.', 400, 'VALIDATION_ERROR');
  }

  const cleanKey = typeof auth.orderKey === 'string' ? auth.orderKey.trim() : '';

  const checkAccess = (order: OrderRecord & { customerId?: number }): boolean => {
    const ownerId = order.customer_id ?? order.customerId;
    if (auth.customerId && ownerId && ownerId === auth.customerId) {
      return true;
    }
    if (cleanKey && order.order_key && timingSafeStringMatch(cleanKey, order.order_key)) {
      return true;
    }
    if (cleanKey) {
      const verified = verifyOrderAccessToken(cleanKey, orderId);
      if (
        verified &&
        (!verified.email ||
          sanitizeEmail(order.billing?.email) === sanitizeEmail(verified.email))
      ) {
        return true;
      }
    }
    return false;
  };

  const authorizedFromLedger = (): OrderRecord => {
    const order = (devOrdersStore.get(orderId) || storefrontOrderLedger.get(orderId)) as
      | (OrderRecord & { customerId?: number })
      | undefined;
    if (!order) {
      throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }
    if (!checkAccess(order)) {
      throw new UpstreamApiError(
        'Please sign in with the order owner account or use your valid order confirmation link.',
        403,
        'ORDER_ACCESS_DENIED'
      );
    }
    return {
      ...order,
      needs_payment: isOrderPayableStatus(order.status, order.needs_payment),
    };
  };

  if (isDevFixtureMode()) {
    return authorizedFromLedger();
  }

  try {
    const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`);
    const mapped = mapOrder(data);
    if (!checkAccess(mapped)) {
      throw new UpstreamApiError(
        'Please sign in with the order owner account or use your valid order confirmation link.',
        403,
        'ORDER_ACCESS_DENIED'
      );
    }

    const [notes, rawDownloads] = await Promise.all([
      fetchCustomerVisibleNotes(orderId),
      data.customer_id ? fetchCustomerDownloadsRaw(data.customer_id) : Promise.resolve([]),
    ]);

    const orderDownloads: OrderDownloadItem[] =
      auth.customerId && data.customer_id === auth.customerId
        ? rawDownloads
            .filter((d) => Number(d.order_id) === orderId)
            .map((d) => ({
              download_id: String(d.download_id),
              download_name: sanitizePlainText(d.download_name || d.file?.name || 'Digital File', 200),
              product_id: Number(d.product_id),
              product_name: sanitizePlainText(d.product_name, 200),
              downloads_remaining: String(d.downloads_remaining ?? 'unlimited'),
              access_expires: d.access_expires || 'never',
              order_id: Number(d.order_id),
            }))
        : [];

    return {
      ...mapped,
      notes,
      downloads: orderDownloads,
    };
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err) && (devOrdersStore.has(orderId) || storefrontOrderLedger.has(orderId))) {
      return authorizedFromLedger();
    }
    throw err;
  }
}

export async function initiateOrderPayAction(
  orderId: number,
  input: {
    customerId?: number;
    orderKey?: string;
    paymentMethod: string;
  }
): Promise<
  | {
      action: 'inline_nomba';
      checkoutLink: string;
      orderReference: string;
      paymentSource: 'nomba-direct' | 'woocommerce-nomba-gateway';
      order: OrderRecord;
    }
  | { action: 'manual_instructions'; order: OrderRecord; gateway: PaymentGatewayInfo }
> {
  const order = await getAuthorizedOrderForCheckout(orderId, {
    customerId: input.customerId,
    orderKey: input.orderKey,
  });

  const normalizedStatus = (order.status || '').toLowerCase();
  const canPayOrUpdateMethod =
    isOrderPayableStatus(order.status, order.needs_payment) || normalizedStatus === 'on-hold';

  if (!canPayOrUpdateMethod) {
    throw new UpstreamApiError(
      `Order #${order.number} is currently "${order.status}" and is not eligible for payment.`,
      409,
      'ORDER_NOT_ELIGIBLE_FOR_PAYMENT'
    );
  }

  const requestedMethodId = sanitizePlainText(input.paymentMethod || order.payment_method, 60) || 'nomba';
  const normalizedRequestedId =
    requestedMethodId.toLowerCase() === 'bank_transfer' ? 'bacs' : requestedMethodId;
  const configured =
    getConfiguredPaymentMethod(requestedMethodId) || getConfiguredPaymentMethod(normalizedRequestedId);
  const gateways = await inspectPaymentGateways().catch(() => []);
  const matchedGateway =
    gateways.find(
      (g) =>
        g.enabled &&
        (g.id.toLowerCase() === requestedMethodId.toLowerCase() ||
          g.id.toLowerCase() === normalizedRequestedId.toLowerCase())
    ) ||
    (configured
      ? { ...configured, supportsStoreApi: false, requiresServerBridge: true, configured: true }
      : null);

  if (!matchedGateway) {
    throw new UpstreamApiError('Selected payment method is unavailable.', 400, 'PAYMENT_METHOD_UNAVAILABLE');
  }

  const cfg = getServerConfig();
  const isNomba =
    matchedGateway.type === 'online-gateway' || matchedGateway.id.toLowerCase().includes('nomba');

  if (isNomba) {
    let activeOrder = order;
    // If customer switches an unpaid on-hold/bacs order to Nomba, set WooCommerce status back to pending first so WooCommerce order-pay accepts it
    if (
      isWooRestConfigured() &&
      (normalizedStatus === 'on-hold' || (order.payment_method || '').toLowerCase() !== 'nomba')
    ) {
      try {
        const { data } = await wooRestRequest<WooRawOrder>(`orders/${order.id}`, {
          method: 'PUT',
          body: {
            payment_method: 'nomba',
            payment_method_title: matchedGateway.title,
            status: 'pending',
          },
        });
        activeOrder = mapOrder(data);
        storefrontOrderLedger.set(order.id, activeOrder);
      } catch (err) {
        if (!isWooRestAuthOrPermissionError(err)) throw err;
        activeOrder = {
          ...order,
          payment_method: 'nomba',
          payment_method_title: matchedGateway.title,
          status: 'pending',
          needs_payment: true,
        };
        storefrontOrderLedger.set(order.id, activeOrder);
      }
    } else if (isDevFixtureMode()) {
      activeOrder = {
        ...order,
        payment_method: 'nomba',
        payment_method_title: matchedGateway.title,
        status: 'pending',
        needs_payment: true,
      };
      if (devOrdersStore.has(order.id)) devOrdersStore.set(order.id, activeOrder);
      storefrontOrderLedger.set(order.id, activeOrder);
    }

    const effectiveKey = input.orderKey || activeOrder.order_key;
    const keyQuery = effectiveKey ? `&key=${encodeURIComponent(effectiveKey)}` : '';
    const callbackUrl = `${cfg.siteUrl}/checkout/verify?orderId=${activeOrder.id}${keyQuery}`;
    const payment = await initiateNombaPayment({
      orderId: activeOrder.id,
      customerEmail: sanitizeEmail(activeOrder.billing?.email) || 'customer@kirasecretskincare1.com',
      callbackUrl,
    });
    return {
      action: 'inline_nomba',
      checkoutLink: payment.checkoutLink,
      orderReference: payment.orderReference,
      paymentSource: payment.source,
      order: activeOrder,
    };
  }

  // Offline / manual transfer payment selection: update method & keep status unpaid/on-hold (never mark paid)
  if (isWooRestConfigured()) {
    const wooMethodId = matchedGateway.id === 'bank_transfer' ? 'bacs' : matchedGateway.id;
    try {
      const { data } = await wooRestRequest<WooRawOrder>(`orders/${order.id}`, {
        method: 'PUT',
        body: {
          payment_method: wooMethodId,
          payment_method_title: matchedGateway.title,
          status: 'on-hold',
        },
      });
      const updated = mapOrder(data);
      storefrontOrderLedger.set(order.id, updated);
      return {
        action: 'manual_instructions',
        order: updated,
        gateway: matchedGateway,
      };
    } catch (err) {
      if (!isWooRestAuthOrPermissionError(err)) throw err;
    }
  }

  const existing = devOrdersStore.get(order.id) || storefrontOrderLedger.get(order.id) || order;
  const updated: OrderRecord = {
    ...existing,
    payment_method: matchedGateway.id,
    payment_method_title: matchedGateway.title,
    status: 'on-hold',
    needs_payment: false,
  };
  if (devOrdersStore.has(order.id)) devOrdersStore.set(order.id, updated);
  storefrontOrderLedger.set(order.id, updated);

  return {
    action: 'manual_instructions',
    order: updated,
    gateway: matchedGateway,
  };
}

export async function getOrderForPaymentVerification(orderId: number): Promise<WooRawOrder | OrderRecord> {
  assertWooConfiguredInProd();
  if (isDevFixtureMode()) {
    const order = devOrdersStore.get(orderId) || storefrontOrderLedger.get(orderId);
    if (!order) throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    return order;
  }
  try {
    const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`);
    return data;
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err)) {
      const fallback = devOrdersStore.get(orderId) || storefrontOrderLedger.get(orderId);
      if (fallback) return fallback;
    }
    throw err;
  }
}

export async function markOrderAsPaid(
  orderId: number,
  transactionReference: string,
  gatewayTitle = 'Nomba Checkout'
): Promise<OrderRecord> {
  assertWooConfiguredInProd();

  if (isDevFixtureMode()) {
    const order = devOrdersStore.get(orderId) || storefrontOrderLedger.get(orderId);
    if (!order) throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    order.status = 'processing';
    order.needs_payment = false;
    order.transaction_id = transactionReference;
    order.payment_method_title = gatewayTitle;
    return order;
  }

  try {
    const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`, {
      method: 'PUT',
      body: {
        set_paid: true,
        status: 'processing',
        transaction_id: transactionReference,
        payment_method_title: gatewayTitle,
      },
    });

    const mapped = mapOrder(data);
    storefrontOrderLedger.set(orderId, mapped);
    return mapped;
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err)) {
      const order = devOrdersStore.get(orderId) || storefrontOrderLedger.get(orderId);
      if (order) {
        order.status = 'processing';
        order.needs_payment = false;
        order.transaction_id = transactionReference;
        order.payment_method_title = gatewayTitle;
        return order;
      }
    }
    throw err;
  }
}

export async function lookupGuestOrder(input: {
  orderNumber: string;
  email: string;
}): Promise<OrderRecord> {
  assertWooConfiguredInProd();
  const cleanOrderNumber = String(input.orderNumber || '').replace(/^#/, '').trim();
  const cleanEmail = String(input.email || '').trim().toLowerCase();

  if (!cleanOrderNumber || !cleanEmail) {
    throw new UpstreamApiError(
      'Please enter both your order number and the billing email address used at checkout.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const lookupInLedger = (): OrderRecord | null => {
    for (const order of [...storefrontOrderLedger.values(), ...devOrdersStore.values()]) {
      const orderNum = String(order.number || order.id).trim();
      const orderEmail = String(order.billing?.email || '').trim().toLowerCase();
      if (orderNum === cleanOrderNumber && orderEmail === cleanEmail) {
        return order;
      }
    }
    return null;
  };

  if (isDevFixtureMode()) {
    const found = lookupInLedger();
    if (found) return found;
    throw new UpstreamApiError(
      'No matching order was found for that order number and email address.',
      404,
      'ORDER_NOT_FOUND'
    );
  }

  const numericId = /^\d+$/.test(cleanOrderNumber) ? Number(cleanOrderNumber) : 0;
  if (numericId > 0) {
    try {
      const { data } = await wooRestRequest<WooRawOrder>(`orders/${numericId}`);
      if (String(data.billing?.email || '').trim().toLowerCase() === cleanEmail) {
        return mapOrder(data);
      }
      if (String(data.number || data.id) === cleanOrderNumber) {
        throw new UpstreamApiError(
          'No matching order was found for that order number and email address.',
          404,
          'ORDER_NOT_FOUND'
        );
      }
    } catch (err) {
      if (err instanceof UpstreamApiError && err.code === 'ORDER_NOT_FOUND') {
        throw err;
      }
      // Fall through to search by order number or ledger fallback
    }
  }

  try {
    const { data } = await wooRestRequest<WooRawOrder[]>('orders', {
      query: { search: cleanOrderNumber, per_page: 10 },
    });
    const matched = data.find(
      (o) =>
        (String(o.number) === cleanOrderNumber || String(o.id) === cleanOrderNumber) &&
        String(o.billing?.email || '').trim().toLowerCase() === cleanEmail
    );

    if (!matched) {
      throw new UpstreamApiError(
        'No matching order was found for that order number and email address.',
        404,
        'ORDER_NOT_FOUND'
      );
    }

    return mapOrder(matched);
  } catch (err) {
    if (isWooRestAuthOrPermissionError(err)) {
      const found = lookupInLedger();
      if (found) return found;
    }
    throw err;
  }
}

export function recordAdminOrder(order: OrderRecord): void {
  if (!order || !order.id) return;
  storefrontOrderLedger.set(order.id, JSON.parse(JSON.stringify(order)) as OrderRecord);
}

export async function listAdminOrders(options: {
  status?: string;
  search?: string;
} = {}): Promise<{ orders: OrderRecord[]; source: 'woocommerce-rest-api' | 'storefront-ledger' }> {
  assertWooConfiguredInProd();
  const statusFilter = sanitizePlainText(options.status || '', 30).toLowerCase();
  const searchTerm = sanitizePlainText(options.search || '', 100).toLowerCase();

  let orders: OrderRecord[] = [];
  let source: 'woocommerce-rest-api' | 'storefront-ledger' = 'storefront-ledger';

  if (isWooRestConfigured()) {
    try {
      const { data } = await wooRestRequest<WooRawOrder[]>('orders', {
        query: {
          per_page: 50,
          orderby: 'date',
          order: 'desc',
          status: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
          search: searchTerm || undefined,
        },
      });
      orders = data.map(mapOrder);
      source = 'woocommerce-rest-api';
    } catch {
      // Fall back to local storefront ledger if REST fails temporarily
    }
  }

  if (source === 'storefront-ledger') {
    const merged = new Map<number, OrderRecord>();
    for (const o of devOrdersStore.values()) merged.set(o.id, o);
    for (const o of storefrontOrderLedger.values()) merged.set(o.id, o);
    orders = Array.from(merged.values()).sort(
      (a, b) => new Date(b.date_created).getTime() - new Date(a.date_created).getTime()
    );
    if (statusFilter && statusFilter !== 'all') {
      orders = orders.filter((o) => o.status.toLowerCase() === statusFilter);
    }
    if (searchTerm) {
      orders = orders.filter((o) => {
        const fullName = `${o.billing?.first_name || ''} ${o.billing?.last_name || ''}`.toLowerCase();
        return (
          String(o.number || o.id).toLowerCase().includes(searchTerm) ||
          fullName.includes(searchTerm) ||
          String(o.billing?.email || '').toLowerCase().includes(searchTerm)
        );
      });
    }
  }

  return { orders, source };
}

const ALLOWED_ORDER_STATUSES = ['pending', 'on-hold', 'processing', 'completed', 'cancelled', 'refunded'];

export async function updateAdminOrderStatus(
  orderId: number,
  input: { status?: string; transactionId?: string }
): Promise<OrderRecord> {
  assertWooConfiguredInProd();
  const cleanId = Number(orderId);
  if (!Number.isInteger(cleanId) || cleanId <= 0) {
    throw new UpstreamApiError('Invalid order identifier.', 400, 'VALIDATION_ERROR');
  }

  const nextStatus = input.status ? sanitizePlainText(input.status, 30).toLowerCase() : undefined;
  if (nextStatus && !ALLOWED_ORDER_STATUSES.includes(nextStatus)) {
    throw new UpstreamApiError('Invalid order status value.', 400, 'VALIDATION_ERROR');
  }
  const cleanTx =
    typeof input.transactionId === 'string' ? sanitizePlainText(input.transactionId, 120) : undefined;

  if (isWooRestConfigured()) {
    try {
      const body: Record<string, unknown> = {};
      if (nextStatus) {
        body.status = nextStatus;
        if (nextStatus === 'processing' || nextStatus === 'completed') {
          body.set_paid = true;
        }
      }
      if (cleanTx !== undefined) {
        body.transaction_id = cleanTx;
      }
      const { data } = await wooRestRequest<WooRawOrder>(`orders/${cleanId}`, {
        method: 'PUT',
        body,
      });
      const mapped = mapOrder(data);
      storefrontOrderLedger.set(cleanId, mapped);
      return mapped;
    } catch (err) {
      if (!isWooRestAuthOrPermissionError(err)) throw err;
    }
  }

  const existing = storefrontOrderLedger.get(cleanId) || devOrdersStore.get(cleanId);
  if (!existing) {
    throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }
  const updated: OrderRecord = {
    ...existing,
    status: nextStatus || existing.status,
    transaction_id: cleanTx !== undefined ? cleanTx : existing.transaction_id,
  };
  if (devOrdersStore.has(cleanId)) {
    devOrdersStore.set(cleanId, updated);
  }
  storefrontOrderLedger.set(cleanId, updated);
  return updated;
}
