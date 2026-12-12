import crypto from 'crypto';
import { assertWooConfiguredInProd, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { allocateDevOrderId, devOrdersStore } from '../devFixtures';
import { UpstreamApiError, wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizeEmail, sanitizePlainText, signOrderAccessToken } from '../security';
import type { CustomerAddress, OrderRecord } from '../../src/types/commerce';
import {
  clearCart,
  getCart,
  resolveWooStateCode,
  selectCartShippingRate,
  updateCartCustomer,
} from './cartService';
import { getConfiguredPaymentMethod, inspectPaymentGateways } from './paymentService';
import { getProductById } from './productService';
import { recordAdminOrder } from './orderService';

export interface CheckoutInput {
  cartToken?: string;
  customerId?: number;
  billing: CustomerAddress;
  shipping?: CustomerAddress;
  shipToDifferentAddress?: boolean;
  customerNote?: string;
  paymentMethod: string;
  selectedShippingRateId?: string;
}

export async function submitCheckoutOrder(
  input: CheckoutInput
): Promise<{
  order: OrderRecord;
  cartToken: string;
  receiptKey: string;
  storeApiPaymentResult?: unknown;
}> {
  assertWooConfiguredInProd();

  const email = sanitizeEmail(input.billing.email);
  const firstName = sanitizePlainText(input.billing.first_name, 80);
  const lastName = sanitizePlainText(input.billing.last_name, 80);
  const phone = sanitizePlainText(input.billing.phone, 40);
  const address1 = sanitizePlainText(input.billing.address_1, 200);
  const city = sanitizePlainText(input.billing.city, 100);
  const state = sanitizePlainText(input.billing.state, 100);

  if (!email || !firstName || !lastName || !phone || !address1 || !city || !state) {
    throw new UpstreamApiError(
      'Please complete all required customer, phone, and delivery address fields.',
      400,
      'CHECKOUT_VALIDATION_ERROR'
    );
  }

  const shippingAddress = input.shipToDifferentAddress && input.shipping ? input.shipping : input.billing;
  if (input.shipToDifferentAddress) {
    const shipAddr1 = sanitizePlainText(shippingAddress.address_1, 200);
    const shipCity = sanitizePlainText(shippingAddress.city, 100);
    const shipState = sanitizePlainText(shippingAddress.state, 100);
    if (!shipAddr1 || !shipCity || !shipState) {
      throw new UpstreamApiError(
        'Please complete the delivery street address, city, and state.',
        400,
        'CHECKOUT_VALIDATION_ERROR'
      );
    }
  }

  let { cart, cartToken } = await getCart(input.cartToken);
  if (!cart.items.length) {
    throw new UpstreamApiError('Your shopping bag is empty.', 400, 'EMPTY_CART');
  }

  // Server-side stock re-validation before creating the order
  for (const item of cart.items) {
    const product = await getProductById(item.id);
    if (!product || product.stock_status === 'outofstock') {
      throw new UpstreamApiError(
        `"${item.name}" is currently unavailable or out of stock.`,
        409,
        'OUT_OF_STOCK'
      );
    }
    if (product.type === 'variable' && item.variation_id) {
      const variation = product.variations.find((v) => v.id === item.variation_id);
      if (variation && variation.stock_status === 'outofstock') {
        throw new UpstreamApiError(
          `The selected option for "${item.name}" is out of stock.`,
          409,
          'OUT_OF_STOCK'
        );
      }
      if (variation && variation.stock_quantity !== null && variation.stock_quantity < item.quantity) {
        throw new UpstreamApiError(
          `Only ${variation.stock_quantity} remaining for "${item.name}".`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }
    } else if (product.stock_quantity !== null && product.stock_quantity < item.quantity) {
      throw new UpstreamApiError(
        `Only ${product.stock_quantity} remaining for "${item.name}".`,
        409,
        'INSUFFICIENT_STOCK'
      );
    }
  }

  const requestedPaymentId = sanitizePlainText(input.paymentMethod, 60) || 'nomba';
  const configuredMethod = getConfiguredPaymentMethod(requestedPaymentId);
  const availableGateways = configuredMethod ? [] : await inspectPaymentGateways().catch(() => []);
  const matchedGateway =
    configuredMethod ||
    availableGateways.find((g) => g.enabled && g.id.toLowerCase() === requestedPaymentId.toLowerCase());

  if (!matchedGateway) {
    throw new UpstreamApiError(
      'The selected payment method is currently disabled or unavailable.',
      400,
      'PAYMENT_METHOD_UNAVAILABLE'
    );
  }

  if (!isWooStoreConfigured()) {
    const orderId = allocateDevOrderId();
    const orderKey = `wc_order_${crypto.randomBytes(8).toString('hex')}`;
    const orderStatus = matchedGateway.id === 'nomba' ? 'pending' : 'on-hold';
    const selectedShipping = cart.shipping_rates.find((r) => r.selected);
    const order: OrderRecord & { customerId?: number } = {
      id: orderId,
      number: String(orderId),
      order_key: orderKey,
      customer_id: input.customerId,
      status: orderStatus,
      needs_payment: orderStatus === 'pending',
      currency: cart.currency.code,
      currency_symbol: cart.currency.symbol,
      date_created: new Date().toISOString(),
      total: cart.totals.total,
      subtotal: cart.totals.subtotal,
      discount_total: cart.totals.discount_total,
      shipping_total: cart.totals.shipping_total,
      total_tax: cart.totals.tax_total,
      payment_method: matchedGateway.id,
      payment_method_title: matchedGateway.title,
      transaction_id: '',
      customer_note: sanitizePlainText(input.customerNote || '', 500),
      billing: {
        ...input.billing,
        email,
        first_name: firstName,
        last_name: lastName,
        phone,
        address_1: address1,
        city,
        state,
        country: sanitizePlainText(input.billing.country || 'NG', 10),
      },
      shipping: {
        ...shippingAddress,
        first_name: sanitizePlainText(shippingAddress.first_name || firstName, 80),
        last_name: sanitizePlainText(shippingAddress.last_name || lastName, 80),
        address_1: sanitizePlainText(shippingAddress.address_1 || address1, 200),
        city: sanitizePlainText(shippingAddress.city || city, 100),
        state: sanitizePlainText(shippingAddress.state || state, 100),
        country: sanitizePlainText(shippingAddress.country || 'NG', 10),
      },
      line_items: cart.items.map((item, idx) => ({
        id: idx + 1,
        name: item.name,
        product_id: item.id,
        variation_id: item.variation_id || 0,
        quantity: item.quantity,
        sku: item.sku,
        total: item.line_total,
        price: Number(item.price),
        image: item.image,
      })),
      shipping_lines: selectedShipping
        ? [
            {
              method_id: selectedShipping.method_id || selectedShipping.rate_id,
              method_title: selectedShipping.name,
              total: selectedShipping.price,
            },
          ]
        : [],
      ...(cart.items_weight ? { total_weight: cart.items_weight } : {}),
      ...(cart.formatted_weight ? { formatted_weight: cart.formatted_weight } : {}),
      customerId: input.customerId,
      isDevFixture: true,
    };

    devOrdersStore.set(orderId, order);
    recordAdminOrder(order);
    const cleared = await clearCart(cartToken);
    const receiptKey = signOrderAccessToken(order.id, email);
    return { order, cartToken: cleared.cartToken, receiptKey };
  }

  // Live WooCommerce Store API checkout
  const billingCountry = sanitizePlainText(input.billing.country || 'NG', 10).toUpperCase() || 'NG';
  const shippingCountry =
    sanitizePlainText(shippingAddress.country || billingCountry, 10).toUpperCase() || billingCountry;
  const resolvedShippingState = resolveWooStateCode(
    shippingCountry,
    sanitizePlainText(shippingAddress.state || state, 100)
  );
  const resolvedShippingCity = sanitizePlainText(shippingAddress.city || city, 100);
  const resolvedShippingAddr1 = sanitizePlainText(shippingAddress.address_1 || address1, 200);
  const resolvedShippingPostcode = sanitizePlainText(
    shippingAddress.postcode ?? input.billing.postcode ?? '',
    30
  );

  // Sync WooCommerce customer address only if shipping destination differs or shipping wasn't calculated yet
  const cartDest = cart.shipping_packages?.[0]?.destination || cart.shipping_address;
  const addressOutOfSync =
    !cart.has_calculated_shipping ||
    (cartDest?.country || '').toUpperCase() !== shippingCountry ||
    (cartDest?.state || '').toUpperCase() !== resolvedShippingState.toUpperCase() ||
    (cartDest?.city || '').toLowerCase() !== resolvedShippingCity.toLowerCase();

  if (cart.needs_shipping !== false && addressOutOfSync) {
    const synced = await updateCartCustomer(cartToken, {
      billing: input.billing,
      shipping: {
        ...shippingAddress,
        country: shippingCountry,
        state: resolvedShippingState,
        city: resolvedShippingCity,
        address_1: resolvedShippingAddr1,
        postcode: resolvedShippingPostcode,
      },
    });
    cart = synced.cart;
    cartToken = synced.cartToken;
  }

  // Authoritative shipping enforcement when physical items require shipping
  if (cart.needs_shipping !== false) {
    if (!cart.has_calculated_shipping || cart.shipping_rates.length === 0) {
      throw new UpstreamApiError(
        'No shipping method is available for the provided delivery address. Please verify your country and state.',
        400,
        'SHIPPING_UNAVAILABLE'
      );
    }

    const desiredRateId = sanitizePlainText(input.selectedShippingRateId || '', 120);
    if (desiredRateId && desiredRateId !== cart.selected_shipping_rate) {
      const rateExists = cart.shipping_rates.some((r) => r.rate_id === desiredRateId);
      if (!rateExists) {
        throw new UpstreamApiError(
          'The chosen shipping method is invalid for your delivery address. Please select an available rate.',
          400,
          'INVALID_SHIPPING_RATE'
        );
      }
      const selected = await selectCartShippingRate(cartToken, desiredRateId);
      cart = selected.cart;
      cartToken = selected.cartToken;
    }

    if (!cart.selected_shipping_rate) {
      throw new UpstreamApiError(
        'Please select a shipping method before placing your order.',
        400,
        'SHIPPING_METHOD_REQUIRED'
      );
    }
  }

  const initialCart = await wooStoreApiRequest<unknown>('cart', { cartToken });
  const storePaymentMethod =
    matchedGateway.id === 'bank_transfer'
      ? 'bacs'
      : sanitizePlainText(matchedGateway.id, 60) || 'nomba';

  const storePayload = {
    billing_address: {
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      address_1: address1,
      address_2: sanitizePlainText(input.billing.address_2 || '', 200),
      city,
      state: resolveWooStateCode(billingCountry, state),
      postcode: sanitizePlainText(input.billing.postcode || '', 30),
      country: billingCountry,
    },
    shipping_address: {
      first_name: sanitizePlainText(shippingAddress.first_name || firstName, 80),
      last_name: sanitizePlainText(shippingAddress.last_name || lastName, 80),
      address_1: resolvedShippingAddr1,
      address_2: sanitizePlainText(shippingAddress.address_2 || '', 200),
      city: resolvedShippingCity,
      state: resolvedShippingState,
      postcode: resolvedShippingPostcode,
      country: shippingCountry,
    },
    customer_note: sanitizePlainText(input.customerNote || '', 500),
    payment_method: storePaymentMethod,
  };

  const checkoutResult = await wooStoreApiRequest<{
    order_id: number;
    order_number: string;
    order_key?: string;
    status: string;
    payment_result?: unknown;
  }>('checkout', {
    method: 'POST',
    cartToken: initialCart.cartToken || cartToken,
    nonce: initialCart.nonce || undefined,
    body: storePayload,
  });

  if (isWooRestConfigured()) {
    const { data: createdOrder } = await wooRestRequest<OrderRecord & { customer_id: number }>(
      `orders/${checkoutResult.data.order_id}`
    );

    if (input.customerId && createdOrder.customer_id !== input.customerId) {
      await wooRestRequest(`orders/${createdOrder.id}`, {
        method: 'PUT',
        body: { customer_id: input.customerId },
      });
      createdOrder.customer_id = input.customerId;
    }

    if (cart.formatted_weight && !createdOrder.formatted_weight) {
      createdOrder.formatted_weight = cart.formatted_weight;
    }
    if (cart.items_weight && !createdOrder.total_weight) {
      createdOrder.total_weight = cart.items_weight;
    }

    recordAdminOrder(createdOrder);
    const receiptKey = signOrderAccessToken(createdOrder.id, createdOrder.billing?.email || email);
    return {
      order: createdOrder,
      cartToken: checkoutResult.cartToken || cartToken,
      receiptKey,
      storeApiPaymentResult: checkoutResult.data.payment_result,
    };
  }

  const orderStatus = checkoutResult.data.status || 'pending';
  const chosenShippingRate = cart.shipping_rates.find((r) => r.selected);
  const order: OrderRecord = {
    id: checkoutResult.data.order_id,
    number: checkoutResult.data.order_number || String(checkoutResult.data.order_id),
    order_key: checkoutResult.data.order_key,
    customer_id: input.customerId,
    status: orderStatus,
    needs_payment: ['pending', 'failed'].includes(orderStatus),
    currency: cart.currency.code,
    currency_symbol: cart.currency.symbol,
    date_created: new Date().toISOString(),
    total: cart.totals.total,
    subtotal: cart.totals.subtotal,
    discount_total: cart.totals.discount_total,
    shipping_total: cart.totals.shipping_total,
    total_tax: cart.totals.tax_total,
    payment_method: matchedGateway.id,
    payment_method_title: matchedGateway.title,
    transaction_id: '',
    customer_note: storePayload.customer_note,
    billing: storePayload.billing_address,
    shipping: storePayload.shipping_address,
    line_items: cart.items.map((item, idx) => ({
      id: idx + 1,
      name: item.name,
      product_id: item.id,
      variation_id: item.variation_id || 0,
      quantity: item.quantity,
      sku: item.sku,
      total: item.line_total,
      price: Number(item.price),
      image: item.image,
    })),
    shipping_lines: chosenShippingRate
      ? [
          {
            method_id: chosenShippingRate.method_id || chosenShippingRate.rate_id,
            method_title: chosenShippingRate.name,
            total: chosenShippingRate.price,
          },
        ]
      : [],
    ...(cart.items_weight ? { total_weight: cart.items_weight } : {}),
    ...(cart.formatted_weight ? { formatted_weight: cart.formatted_weight } : {}),
  };

  recordAdminOrder(order);
  const receiptKey = signOrderAccessToken(order.id, email);
  return {
    order,
    cartToken: checkoutResult.cartToken || cartToken,
    receiptKey,
    storeApiPaymentResult: checkoutResult.data.payment_result,
  };
}
