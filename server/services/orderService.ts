import { assertWooConfiguredInProd, isDevFixtureMode, isWooRestConfigured } from '../config';
import { devOrdersStore } from '../devFixtures';
import { UpstreamApiError, wooRestRequest } from '../httpClient';
import { sanitizePlainText } from '../security';
import type { CustomerAddress, OrderRecord } from '../../src/types/commerce';

const storefrontOrderLedger = new Map<number, OrderRecord>();

interface WooRawOrder {
  id: number;
  number: string;
  status: string;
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
    total: string;
    price: number;
    image?: { src?: string };
  }>;
}

function mapOrder(raw: WooRawOrder): OrderRecord {
  const subtotalNum = raw.line_items.reduce((sum, li) => sum + Number(li.total || 0), 0);
  return {
    id: raw.id,
    number: raw.number || String(raw.id),
    status: raw.status,
    currency: raw.currency || 'NGN',
    currency_symbol: raw.currency_symbol || '₦',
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
      image: li.image?.src,
    })),
  };
}

export async function listCustomerOrders(customerId: number): Promise<OrderRecord[]> {
  assertWooConfiguredInProd();

  if (isDevFixtureMode()) {
    const orders: OrderRecord[] = [];
    for (const order of devOrdersStore.values()) {
      if ((order as OrderRecord & { customerId?: number }).customerId === customerId) {
        orders.push(order);
      }
    }
    return orders.sort(
      (a, b) => new Date(b.date_created).getTime() - new Date(a.date_created).getTime()
    );
  }

  const { data } = await wooRestRequest<WooRawOrder[]>('orders', {
    query: {
      customer: customerId,
      per_page: 50,
      orderby: 'date',
      order: 'desc',
    },
  });

  return data.map(mapOrder);
}

export async function getCustomerOrderDetail(
  orderId: number,
  customerId: number
): Promise<OrderRecord> {
  assertWooConfiguredInProd();

  if (isDevFixtureMode()) {
    const order = devOrdersStore.get(orderId) as (OrderRecord & { customerId?: number }) | undefined;
    if (!order || order.customerId !== customerId) {
      throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }
    return order;
  }

  const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`);
  if (data.customer_id !== customerId) {
    throw new UpstreamApiError('You are not authorized to view this order.', 403, 'FORBIDDEN');
  }
  return mapOrder(data);
}

export async function getOrderForPaymentVerification(orderId: number): Promise<WooRawOrder | OrderRecord> {
  assertWooConfiguredInProd();
  if (isDevFixtureMode()) {
    const order = devOrdersStore.get(orderId);
    if (!order) throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    return order;
  }
  const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`);
  return data;
}

export async function markOrderAsPaid(
  orderId: number,
  transactionReference: string,
  gatewayTitle = 'Nomba Checkout'
): Promise<OrderRecord> {
  assertWooConfiguredInProd();

  if (isDevFixtureMode()) {
    const order = devOrdersStore.get(orderId);
    if (!order) throw new UpstreamApiError('Order not found.', 404, 'ORDER_NOT_FOUND');
    order.status = 'processing';
    order.transaction_id = transactionReference;
    order.payment_method_title = gatewayTitle;
    return order;
  }

  const { data } = await wooRestRequest<WooRawOrder>(`orders/${orderId}`, {
    method: 'PUT',
    body: {
      set_paid: true,
      status: 'processing',
      transaction_id: transactionReference,
      payment_method_title: gatewayTitle,
    },
  });

  return mapOrder(data);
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

  if (isDevFixtureMode()) {
    for (const order of devOrdersStore.values()) {
      const orderNum = String(order.number || order.id).trim();
      const orderEmail = String(order.billing?.email || '').trim().toLowerCase();
      if (orderNum === cleanOrderNumber && orderEmail === cleanEmail) {
        return order;
      }
    }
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
      // Fall through to search by order number if 404 (e.g. custom sequential order number)
    }
  }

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
