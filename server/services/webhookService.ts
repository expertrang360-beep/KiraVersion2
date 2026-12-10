import { catalogCache } from '../cache';
import { getServerConfig } from '../config';
import { hasProcessedIdempotencyKey, markIdempotencyKey, verifyHmacSignature } from '../security';
import { verifyAndSettleNombaTransaction } from './paymentService';

export interface WebhookProcessResult {
  accepted: boolean;
  duplicate: boolean;
  topic: string;
  action: string;
}

export function processWooCommerceWebhook(input: {
  rawBody: Buffer;
  signature: string | undefined;
  topic: string | undefined;
  deliveryId: string | undefined;
  payload: Record<string, unknown>;
}): WebhookProcessResult {
  const cfg = getServerConfig();
  if (!cfg.woo.webhookSecret) {
    throw new Error('WOOCOMMERCE_WEBHOOK_SECRET is not configured.');
  }

  const valid = verifyHmacSignature(input.rawBody, input.signature, cfg.woo.webhookSecret, 'base64');
  if (!valid) {
    const err = new Error('Invalid WooCommerce webhook signature.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  const topic = (input.topic || 'unknown').toLowerCase();
  const deliveryKey = input.deliveryId
    ? `woo:webhook:${input.deliveryId}`
    : `woo:webhook:${topic}:${String(input.payload?.id || '')}:${String(input.payload?.date_modified || '')}`;

  if (hasProcessedIdempotencyKey(deliveryKey)) {
    return { accepted: true, duplicate: true, topic, action: 'ignored-duplicate' };
  }

  let action = 'acknowledged';

  if (topic.startsWith('product.')) {
    catalogCache.invalidatePrefix('products:');
    catalogCache.invalidatePrefix('categories:');
    catalogCache.invalidatePrefix('variations:');
    action = 'invalidated-product-cache';
  } else if (topic.startsWith('order.')) {
    action = 'order-event-logged';
  }

  markIdempotencyKey(deliveryKey, { topic, action });
  return { accepted: true, duplicate: false, topic, action };
}

export async function processNombaWebhook(input: {
  rawBody: Buffer;
  signature: string | undefined;
  payload: Record<string, unknown>;
}): Promise<{ accepted: boolean; duplicate: boolean; action: string }> {
  const cfg = getServerConfig();
  if (!cfg.nomba.webhookSecret) {
    throw new Error('NOMBA_WEBHOOK_SECRET is not configured.');
  }

  const valid = verifyHmacSignature(input.rawBody, input.signature, cfg.nomba.webhookSecret, 'hex');
  if (!valid) {
    const err = new Error('Invalid Nomba webhook signature.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  const data = (input.payload?.data || {}) as {
    order?: { orderReference?: string; customerId?: string };
    transaction?: { transactionId?: string };
  };
  const orderReference = data?.order?.orderReference || '';
  const orderId = Number(data?.order?.customerId || 0);
  const eventKey = `nomba:webhook:${orderReference}:${data?.transaction?.transactionId || ''}`;

  if (hasProcessedIdempotencyKey(eventKey)) {
    return { accepted: true, duplicate: true, action: 'ignored-duplicate' };
  }

  if (orderId && orderReference) {
    await verifyAndSettleNombaTransaction({ orderId, orderReference });
    markIdempotencyKey(eventKey, { orderId, orderReference });
    return { accepted: true, duplicate: false, action: 'order-verified-and-settled' };
  }

  markIdempotencyKey(eventKey, { skipped: true });
  return { accepted: true, duplicate: false, action: 'acknowledged' };
}
