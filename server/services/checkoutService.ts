import crypto from 'crypto';
import { assertWooConfiguredInProd, isWooRestConfigured, isWooStoreConfigured } from '../config';
import { allocateDevOrderId, devOrdersStore } from '../devFixtures';
import { isWooRestAuthOrPermissionError, UpstreamApiError, wooRestRequest, wooStoreApiRequest } from '../httpClient';
import { sanitizeEmail, sanitizePlainText, signOrderAccessToken } from '../security';
import type { CartState, CurrencyOption, CustomerAddress, OrderRecord } from '../../src/types/commerce';
import {
  clearCart,
  getCart,
  mapStoreApiCart,
  resolveWooStateCode,
  selectCartShippingRate,
  updateCartCustomer,
  type StoreApiCartRaw,
} from './cartService';
import {
  convertCurrencyAmount,
  getYayCurrencyId,
  resolveCurrencyOption,
  roundCurrencyAmount,
} from './currencyService';
import { mapOrder, recordAdminOrder } from './orderService';
import { getConfiguredPaymentMethod, inspectPaymentGateways } from './paymentService';
import { getCategoryVisibilityState, isProductInHiddenCategory } from './categoryVisibilityService';
import { getProductById } from './productService';

export interface CheckoutInput {
  cartToken?: string;
  customerId?: number;
  billing: CustomerAddress;
  shipping?: CustomerAddress;
  shipToDifferentAddress?: boolean;
  customerNote?: string;
  paymentMethod: string;
  selectedShippingRateId?: string;
  currency?: string;
}

interface ConvertedOrderAmounts {
  decimals: number;
  items: Array<{
    item: CartState['items'][number];
    subtotalNum: number;
    totalNum: number;
    subtotalStr: string;
    totalStr: string;
    unitPrice: number;
  }>;
  subtotalStr: string;
  discountStr: string;
  shippingNum: number;
  shippingStr: string;
  taxNum: number;
  taxStr: string;
  totalStr: string;
}

async function buildConvertedOrderAmounts(
  cart: CartState,
  targetCurrency: CurrencyOption
): Promise<ConvertedOrderAmounts> {
  const sourceCurrency = (cart.currency.code || 'NGN').toUpperCase();
  const decimals = Math.max(0, targetCurrency.minorUnit ?? 2);
  const fmt = (n: number) => roundCurrencyAmount(n, decimals).toFixed(decimals);

  const items = await Promise.all(
    cart.items.map(async (item) => {
      const rawSub = Number(item.line_subtotal || item.line_total || 0);
      const rawTot = Number(item.line_total || 0);
      const subtotalNum = await convertCurrencyAmount(rawSub, sourceCurrency, targetCurrency);
      const totalNum = await convertCurrencyAmount(rawTot, sourceCurrency, targetCurrency);
      return {
        item,
        subtotalNum,
        totalNum,
      };
    })
  );

  // Ensure any cart-level coupon discount not already subtracted from item.line_total is reflected
  const rawItemDiscountSum = cart.items.reduce(
    (s, it) => s + Math.max(0, Number(it.line_subtotal || it.line_total || 0) - Number(it.line_total || 0)),
    0
  );
  const rawTotalDiscount = Number(cart.totals.discount_total || 0);
  if (rawTotalDiscount > rawItemDiscountSum + 0.01) {
    const extraDiscountConverted = await convertCurrencyAmount(
      rawTotalDiscount - rawItemDiscountSum,
      sourceCurrency,
      targetCurrency
    );
    const itemsTotalSum = items.reduce((s, it) => s + it.totalNum, 0);
    if (itemsTotalSum > 0 && extraDiscountConverted > 0) {
      let remaining = extraDiscountConverted;
      items.forEach((it, idx) => {
        if (idx === items.length - 1) {
          it.totalNum = Math.max(0, roundCurrencyAmount(it.totalNum - remaining, decimals));
        } else {
          const share = roundCurrencyAmount((it.totalNum / itemsTotalSum) * extraDiscountConverted, decimals);
          const applied = Math.min(it.totalNum, share);
          it.totalNum = roundCurrencyAmount(it.totalNum - applied, decimals);
          remaining = roundCurrencyAmount(remaining - applied, decimals);
        }
      });
    }
  }

  const finalItems = items.map((it) => {
    const qty = Math.max(1, it.item.quantity || 1);
    return {
      item: it.item,
      subtotalNum: it.subtotalNum,
      totalNum: it.totalNum,
      subtotalStr: fmt(it.subtotalNum),
      totalStr: fmt(it.totalNum),
      unitPrice: roundCurrencyAmount(it.totalNum / qty, decimals),
    };
  });

  const selectedShipping = cart.shipping_rates.find((r) => r.selected);
  const rawShipping = selectedShipping
    ? Number(selectedShipping.price || cart.totals.shipping_total || 0)
    : Number(cart.totals.shipping_total || 0);
  const shippingNum = await convertCurrencyAmount(rawShipping, sourceCurrency, targetCurrency);
  const taxNum = await convertCurrencyAmount(Number(cart.totals.tax_total || 0), sourceCurrency, targetCurrency);

  const subtotalNum = roundCurrencyAmount(
    finalItems.reduce((sum, it) => sum + it.subtotalNum, 0),
    decimals
  );
  const itemsAfterDiscountNum = roundCurrencyAmount(
    finalItems.reduce((sum, it) => sum + it.totalNum, 0),
    decimals
  );
  const discountNum = roundCurrencyAmount(Math.max(0, subtotalNum - itemsAfterDiscountNum), decimals);
  const totalNum = roundCurrencyAmount(itemsAfterDiscountNum + shippingNum + taxNum, decimals);

  return {
    decimals,
    items: finalItems,
    subtotalStr: fmt(subtotalNum),
    discountStr: fmt(discountNum),
    shippingNum,
    shippingStr: fmt(shippingNum),
    taxNum,
    taxStr: fmt(taxNum),
    totalStr: fmt(totalNum),
  };
}

export async function submitCheckoutOrder(
  input: CheckoutInput
): Promise<{
  order: OrderRecord;
  cartToken: string;
  receiptKey: string;
  baseTotalNgn: number;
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

  let { cart, cartToken } = await getCart(input.cartToken, {
    timeoutMs: 15000,
    skipCircuitBreaker: true,
    allowFallback: false,
  });
  if (!cart.items.length) {
    throw new UpstreamApiError('Your shopping bag is empty.', 400, 'EMPTY_CART');
  }

  const requestedCurrencyCode = sanitizePlainText(input.currency || '', 8).toUpperCase();
  const baseCurrencyCode = (cart.currency.code || 'NGN').toUpperCase();
  const targetCurrency = await resolveCurrencyOption(requestedCurrencyCode || baseCurrencyCode);
  if (!targetCurrency) {
    throw new UpstreamApiError(
      `Currency "${requestedCurrencyCode}" is not supported for checkout.`,
      400,
      'UNSUPPORTED_CURRENCY'
    );
  }
  const isBaseCurrency = targetCurrency.code === baseCurrencyCode;

  // Server-side paused-category & stock re-validation in parallel (single pass, no duplicate Woo calls)
  const validatedProducts = await Promise.all(
    cart.items.map(async (item) => ({
      item,
      product: await getProductById(item.id, { includeHidden: true }),
    }))
  );

  const pausedNames = Array.from(
    new Set(
      validatedProducts
        .filter(({ product }) => product && isProductInHiddenCategory(product))
        .map(({ item }) => item.name)
    )
  );
  if (pausedNames.length > 0) {
    throw new UpstreamApiError(
      `Some items in your bag are unavailable right now: ${pausedNames.join(', ')}. ${getCategoryVisibilityState().reasonNote}`,
      409,
      'CATEGORY_PAUSED'
    );
  }

  for (const { item, product } of validatedProducts) {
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
  const normalizedPaymentId =
    requestedPaymentId.toLowerCase() === 'bank_transfer' ? 'bacs' : requestedPaymentId.toLowerCase();
  const configuredMethod = getConfiguredPaymentMethod(requestedPaymentId);
  const availableGateways = configuredMethod ? [] : await inspectPaymentGateways().catch(() => []);
  const matchedGateway =
    configuredMethod ||
    availableGateways.find(
      (g) =>
        g.enabled &&
        (g.id.toLowerCase() === requestedPaymentId.toLowerCase() ||
          g.id.toLowerCase() === normalizedPaymentId)
    );

  if (!matchedGateway) {
    throw new UpstreamApiError(
      'The selected payment method is currently disabled or unavailable.',
      400,
      'PAYMENT_METHOD_UNAVAILABLE'
    );
  }

  const isNombaMethod =
    matchedGateway.type === 'online-gateway' || matchedGateway.id.toLowerCase().includes('nomba');
  const baseTotalNgn = Number(cart.totals.total || 0);

  if (!isWooStoreConfigured()) {
    const converted = await buildConvertedOrderAmounts(cart, targetCurrency);
    const orderId = allocateDevOrderId();
    const orderKey = `wc_order_${crypto.randomBytes(8).toString('hex')}`;
    const orderStatus = isNombaMethod ? 'pending' : 'on-hold';
    const selectedShipping = cart.shipping_rates.find((r) => r.selected);
    const order: OrderRecord & { customerId?: number } = {
      id: orderId,
      number: String(orderId),
      order_key: orderKey,
      customer_id: input.customerId,
      status: orderStatus,
      needs_payment: orderStatus === 'pending',
      currency: targetCurrency.code,
      currency_symbol: targetCurrency.symbol,
      date_created: new Date().toISOString(),
      total: converted.totalStr,
      subtotal: converted.subtotalStr,
      discount_total: converted.discountStr,
      shipping_total: converted.shippingStr,
      total_tax: converted.taxStr,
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
      line_items: converted.items.map((ci, idx) => ({
        id: idx + 1,
        name: ci.item.name,
        product_id: ci.item.id,
        variation_id: ci.item.variation_id || 0,
        quantity: ci.item.quantity,
        sku: ci.item.sku,
        total: ci.totalStr,
        price: ci.unitPrice,
        image: ci.item.image,
      })),
      shipping_lines: selectedShipping
        ? [
            {
              method_id: selectedShipping.method_id || selectedShipping.rate_id,
              method_title: selectedShipping.name,
              total: converted.shippingStr,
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
    return { order, cartToken: cleared.cartToken, receiptKey, baseTotalNgn };
  }

  // Live WooCommerce shipping sync & validation
  const billingCountry = sanitizePlainText(input.billing.country || 'NG', 10).toUpperCase() || 'NG';
  const shippingCountry =
    sanitizePlainText(shippingAddress.country || billingCountry, 10).toUpperCase() || billingCountry;
  const resolvedBillingState = resolveWooStateCode(billingCountry, state);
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

  const finalBaseTotalNgn = Number(cart.totals.total || 0);
  const storePaymentMethod =
    matchedGateway.id === 'bank_transfer'
      ? 'bacs'
      : sanitizePlainText(matchedGateway.id, 60) || 'nomba';

  const normalizedBillingAddress = {
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
    address_1: address1,
    address_2: sanitizePlainText(input.billing.address_2 || '', 200),
    city,
    state: resolvedBillingState,
    postcode: sanitizePlainText(input.billing.postcode || '', 30),
    country: billingCountry,
  };

  const normalizedShippingAddress = {
    first_name: sanitizePlainText(shippingAddress.first_name || firstName, 80),
    last_name: sanitizePlainText(shippingAddress.last_name || lastName, 80),
    address_1: resolvedShippingAddr1,
    address_2: sanitizePlainText(shippingAddress.address_2 || '', 200),
    city: resolvedShippingCity,
    state: resolvedShippingState,
    postcode: resolvedShippingPostcode,
    country: shippingCountry,
  };

  const cleanCustomerNote = sanitizePlainText(input.customerNote || '', 500);
  const yayCurrencyId = await getYayCurrencyId(targetCurrency.code).catch(() => null);
  const yayCookie = yayCurrencyId ? `yay_currency_widget=${yayCurrencyId}` : undefined;

  // For non-base currencies not configured natively in YayCurrency on WooCommerce,
  // create the order via WooCommerce REST API in the chosen currency if REST permissions are available.
  if (!isBaseCurrency && !yayCurrencyId && isWooRestConfigured()) {
    try {
      const converted = await buildConvertedOrderAmounts(cart, targetCurrency);
      const chosenShippingRate = cart.shipping_rates.find((r) => r.selected);

      const restPayload = {
        currency: targetCurrency.code,
        status: 'pending',
        set_paid: false,
        customer_id: input.customerId || 0,
        payment_method: storePaymentMethod,
        payment_method_title: matchedGateway.title,
        customer_note: cleanCustomerNote,
        billing: normalizedBillingAddress,
        shipping: normalizedShippingAddress,
        line_items: converted.items.map((ci) => ({
          product_id: ci.item.id,
          ...(ci.item.variation_id ? { variation_id: ci.item.variation_id } : {}),
          quantity: ci.item.quantity,
          subtotal: ci.subtotalStr,
          total: ci.totalStr,
        })),
        shipping_lines: chosenShippingRate
          ? [
              {
                method_id: chosenShippingRate.method_id || chosenShippingRate.rate_id,
                method_title: chosenShippingRate.name,
                total: converted.shippingStr,
              },
            ]
          : [],
        ...(converted.taxNum > 0
          ? {
              fee_lines: [
                {
                  name: 'Tax',
                  total: converted.taxStr,
                  tax_status: 'none',
                },
              ],
            }
          : {}),
        meta_data: [
          { key: '_kira_settlement_currency', value: targetCurrency.code },
          { key: '_kira_base_currency', value: baseCurrencyCode },
          { key: '_kira_base_total_ngn', value: String(finalBaseTotalNgn) },
          { key: '_kira_fx_rate', value: String(targetCurrency.rateFromNgn) },
          ...(cart.coupons.length
            ? [
                {
                  key: '_kira_applied_coupons',
                  value: cart.coupons.map((c) => c.code).join(', '),
                },
              ]
            : []),
          ...(cart.items_weight
            ? [{ key: '_cart_weight', value: String(cart.items_weight) }]
            : []),
          ...(cart.formatted_weight
            ? [{ key: '_order_weight', value: String(cart.formatted_weight) }]
            : []),
        ],
      };

      const { data: createdRaw } = await wooRestRequest<Parameters<typeof mapOrder>[0]>('orders', {
        method: 'POST',
        body: restPayload,
        timeoutMs: 30000,
        skipCircuitBreaker: true,
      });

      let finalRaw = createdRaw;
      // Transition offline/manual orders from pending -> on-hold so WooCommerce fires
      // New Order & Customer On-Hold Order emails in the order's settled currency.
      if (!isNombaMethod) {
        const { data: onHoldRaw } = await wooRestRequest<Parameters<typeof mapOrder>[0]>(
          `orders/${createdRaw.id}`,
          {
            method: 'PUT',
            body: { status: 'on-hold' },
            timeoutMs: 15000,
            skipCircuitBreaker: true,
          }
        );
        finalRaw = onHoldRaw;
      }

      const mappedOrder = mapOrder(finalRaw);
      if (cart.formatted_weight && !mappedOrder.formatted_weight) {
        mappedOrder.formatted_weight = cart.formatted_weight;
      }
      if (cart.items_weight && !mappedOrder.total_weight) {
        mappedOrder.total_weight = cart.items_weight;
      }

      recordAdminOrder(mappedOrder);
      const cleared = await clearCart(cartToken).catch(() => ({ cartToken }));
      const receiptKey = signOrderAccessToken(mappedOrder.id, mappedOrder.billing?.email || email);
      return {
        order: mappedOrder,
        cartToken: cleared.cartToken || cartToken,
        receiptKey,
        baseTotalNgn: finalBaseTotalNgn,
      };
    } catch (err) {
      if (!isWooRestAuthOrPermissionError(err)) {
        throw err;
      }
      // If REST API keys lack permissions (401/403), fall through to Store API checkout
    }
  }

  // Native WooCommerce Store API checkout (passes YayCurrency cookie for NGN/USD so WooCommerce
  // Orders, transactional emails, Nomba checkout, and Bank Transfer settle directly in customer's chosen currency)
  const initialCart = await wooStoreApiRequest<StoreApiCartRaw>('cart', {
    cartToken,
    cookies: yayCookie,
    timeoutMs: 15000,
    skipCircuitBreaker: true,
  });
  const storePayload = {
    billing_address: normalizedBillingAddress,
    shipping_address: normalizedShippingAddress,
    customer_note: cleanCustomerNote,
    payment_method: storePaymentMethod,
  };

  // Order creation triggers DB writes, email dispatch, and Nomba redirect initialization synchronously on WooCommerce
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
    cookies: yayCookie,
    body: storePayload,
    timeoutMs: 45000,
    skipCircuitBreaker: true,
  });

  if (isWooRestConfigured()) {
    try {
      const { data: rawOrder } = await wooRestRequest<Parameters<typeof mapOrder>[0]>(
        `orders/${checkoutResult.data.order_id}`,
        {
          timeoutMs: 15000,
          skipCircuitBreaker: true,
        }
      );

      if (input.customerId && rawOrder.customer_id !== input.customerId) {
        await wooRestRequest(`orders/${rawOrder.id}`, {
          method: 'PUT',
          body: { customer_id: input.customerId },
          timeoutMs: 10000,
          skipCircuitBreaker: true,
        }).catch(() => null);
        rawOrder.customer_id = input.customerId;
      }

      const createdOrder = mapOrder(rawOrder);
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
        baseTotalNgn: finalBaseTotalNgn,
        storeApiPaymentResult: checkoutResult.data.payment_result,
      };
    } catch {
      // REST order fetch failed (e.g. 401/403 key permissions); build authoritative OrderRecord from Store API response below
    }
  }

  const storeCartMapped = mapStoreApiCart(initialCart.data);
  const storeCartMatchesTarget = storeCartMapped.currency.code.toUpperCase() === targetCurrency.code;
  const converted = await buildConvertedOrderAmounts(cart, targetCurrency);
  const orderStatus = checkoutResult.data.status || (isNombaMethod ? 'pending' : 'on-hold');
  const chosenShippingRate = (storeCartMatchesTarget ? storeCartMapped : cart).shipping_rates.find(
    (r) => r.selected
  );

  const order: OrderRecord = {
    id: checkoutResult.data.order_id,
    number: checkoutResult.data.order_number || String(checkoutResult.data.order_id),
    order_key: checkoutResult.data.order_key,
    customer_id: input.customerId,
    status: orderStatus,
    needs_payment: ['pending', 'failed'].includes(orderStatus.toLowerCase()),
    currency: targetCurrency.code,
    currency_symbol: storeCartMatchesTarget ? storeCartMapped.currency.symbol : targetCurrency.symbol,
    date_created: new Date().toISOString(),
    total: storeCartMatchesTarget ? storeCartMapped.totals.total : converted.totalStr,
    subtotal: storeCartMatchesTarget ? storeCartMapped.totals.subtotal : converted.subtotalStr,
    discount_total: storeCartMatchesTarget ? storeCartMapped.totals.discount_total : converted.discountStr,
    shipping_total: storeCartMatchesTarget ? storeCartMapped.totals.shipping_total : converted.shippingStr,
    total_tax: storeCartMatchesTarget ? storeCartMapped.totals.tax_total : converted.taxStr,
    payment_method: storePaymentMethod,
    payment_method_title: matchedGateway.title,
    transaction_id: '',
    customer_note: storePayload.customer_note,
    billing: storePayload.billing_address,
    shipping: storePayload.shipping_address,
    line_items: storeCartMatchesTarget
      ? storeCartMapped.items.map((item, idx) => ({
          id: idx + 1,
          name: item.name,
          product_id: item.id,
          variation_id: item.variation_id || 0,
          quantity: item.quantity,
          sku: item.sku,
          total: item.line_total,
          price: Number(item.price || 0),
          image: item.image,
        }))
      : converted.items.map((ci, idx) => ({
          id: idx + 1,
          name: ci.item.name,
          product_id: ci.item.id,
          variation_id: ci.item.variation_id || 0,
          quantity: ci.item.quantity,
          sku: ci.item.sku,
          total: ci.totalStr,
          price: ci.unitPrice,
          image: ci.item.image,
        })),
    shipping_lines: chosenShippingRate
      ? [
          {
            method_id: chosenShippingRate.method_id || chosenShippingRate.rate_id,
            method_title: chosenShippingRate.name,
            total: storeCartMatchesTarget ? storeCartMapped.totals.shipping_total : converted.shippingStr,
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
    baseTotalNgn: finalBaseTotalNgn,
    storeApiPaymentResult: checkoutResult.data.payment_result,
  };
}
