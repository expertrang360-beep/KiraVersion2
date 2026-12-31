import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  BankTransferDetailsCard,
  consumePendingNombaSession,
  isAllowedNombaUrl,
  matchGatewayForMethod,
  NombaRedirectCheckoutPanel,
  setPendingNombaSession,
  type NombaInlineSession,
} from '../components/payment/OrderPaymentPanels';
import {
  OrderShippingSummary,
  ShippingAddressForm,
  ShippingMethodSelector,
  ShippingRateSummary,
} from '../components/shipping';
import { useStore } from '../context/StoreContext';
import { trackAnalyticsEvent, trackGtagPurchase } from '../lib/analytics';
import { apiRequest } from '../lib/apiClient';
import { formatDateShort, formatMoney, formatOrderStatus } from '../lib/format';
import { applyPageSeo } from '../lib/seo';
import type {
  CurrencyCode,
  OrderRecord,
  PaymentGatewayInfo,
  ShippingDestination,
} from '../types/commerce';

function OrderPaymentInstructions({
  order,
  gateways,
  onCopy,
}: {
  order: OrderRecord;
  gateways: PaymentGatewayInfo[];
  onCopy: (text: string) => void;
}) {
  const matchedGateway = matchGatewayForMethod(gateways, order.payment_method);

  if (!matchedGateway) return null;

  if (
    matchedGateway.type === 'bank_transfer' ||
    matchedGateway.type === 'western_union' ||
    Boolean(matchedGateway.bankAccounts?.length) ||
    Boolean(matchedGateway.remittanceDetails)
  ) {
    return <BankTransferDetailsCard order={order} gateway={matchedGateway} onCopy={onCopy} />;
  }

  return (
    <div className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-5 text-xs text-[#172337] dark:text-[#F8FAFC] leading-relaxed space-y-2">
      <p className="font-semibold text-sm">Payment Method: {matchedGateway.title}</p>
      {(matchedGateway.instructions || matchedGateway.description) && (
        <p className="text-[#526075] dark:text-[#94A3B8]">
          {matchedGateway.instructions || matchedGateway.description}
        </p>
      )}
      <p className="text-[#526075] dark:text-[#94A3B8]">
        Reference your order number <strong>#{order.number}</strong> when contacting concierge support.
      </p>
    </div>
  );
}

export function OrderReceivedPage({
  orderId,
  orderKey,
}: {
  orderId: number;
  orderKey?: string;
}) {
  const { customer, authLoading, navigate, showToast } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [gateways, setGateways] = useState<PaymentGatewayInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const searchParams = new URLSearchParams(window.location.search);
  const paymentNotice = searchParams.get('paymentNotice');

  useEffect(() => {
    applyPageSeo({
      title: `Order Confirmation #${orderId} – Kira Secret Skincare`,
      description: 'Order receipt and fulfillment summary for your Kira Secret Skincare order.',
      canonicalPath: `/checkout/order-received/${orderId}`,
      noIndex: true,
    });
  }, [orderId]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = orderKey ? `?key=${encodeURIComponent(orderKey)}` : '';
    apiRequest<{ order: OrderRecord; gateways: PaymentGatewayInfo[] }>(
      `/api/checkout/order-received/${orderId}${qs}`
    )
      .then((res) => {
        if (!cancelled) {
          setOrder(res.order);
          setGateways(res.gateways || []);
          trackGtagPurchase(
            res.order.id,
            Number(res.order.total || 0),
            res.order.line_items.map((li) => ({
              id: li.product_id,
              name: li.name,
              quantity: li.quantity,
              price: Number(li.price || 0),
            }))
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to retrieve order confirmation.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderId, orderKey, customer?.id, authLoading]);

  if (loading || authLoading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 space-y-4 animate-pulse">
        <div className="h-8 w-56 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
        <div className="h-48 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-[#2370F4] dark:text-[#60A5FA] mx-auto" />
        <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
          Order Confirmation Unavailable
        </h1>
        <p className="text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
          {error || 'For your privacy, order receipts require signing in as the order owner or opening your private confirmation link.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {!customer && (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md text-[#172337] dark:text-[#F8FAFC]"
          >
            Track Order by Number
          </button>
        </div>
      </div>
    );
  }

  const isPaid = order.status === 'processing' || order.status === 'completed';
  const keyParam = orderKey ? `?key=${encodeURIComponent(orderKey)}` : '';

  return (
    <div className="max-w-2xl mx-auto px-4 py-14 space-y-6">
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-5">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">
              Order Confirmation
            </p>
            <h1 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              Order #{order.number}
            </h1>
            <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8]">
              Placed {formatDateShort(order.date_created)}
            </p>
          </div>
          <div className="text-right space-y-1">
            <span className="inline-block px-2.5 py-1 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC]">
              {formatOrderStatus(order.status)}
            </span>
            <p className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
              Payment: {isPaid ? 'Confirmed' : order.needs_payment ? 'Awaiting Payment' : 'Pending Verification'}
            </p>
          </div>
        </div>

        {paymentNotice && (
          <div
            role="status"
            className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 text-xs text-[#172337] dark:text-[#F8FAFC] flex gap-3"
          >
            <AlertCircle className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">Online Payment Pending</p>
              <p className="text-[#526075] dark:text-[#94A3B8]">{paymentNotice}</p>
            </div>
          </div>
        )}

        {(order.needs_payment || order.status === 'on-hold') && (
          <div className="bg-[#F4F7FC]/80 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs space-y-0.5">
              <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                {order.status === 'on-hold'
                  ? 'Order placed on hold awaiting transfer confirmation'
                  : 'Payment is required to begin dispatch'}
              </p>
              <p className="text-[#526075] dark:text-[#94A3B8]">
                {order.status === 'on-hold'
                  ? 'Transfer using the bank details below or open the Order Pay page to pay instantly with Nomba.'
                  : 'Complete online payment via Nomba or view Direct Bank Transfer account details.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/checkout/order-pay/${order.id}${keyParam}`)}
              className="px-4 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md whitespace-nowrap"
            >
              {order.status === 'on-hold' ? 'Pay Online / Transfer Page' : 'Pay Now'}
            </button>
          </div>
        )}

        <OrderPaymentInstructions order={order} gateways={gateways} onCopy={showToast} />

        <div className="space-y-2 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#526075] dark:text-[#94A3B8] pb-1">
            Purchased Items
          </h2>
          {order.line_items.map((item) => (
            <div key={item.id} className="flex justify-between gap-4 py-1.5">
              <span className="text-[#172337] dark:text-[#F8FAFC]">
                {item.name} × {item.quantity}
              </span>
              <span className="tabular-nums font-medium shrink-0 text-[#172337] dark:text-[#F8FAFC]">
                {formatMoney(item.total, order.currency_symbol, order.currency)}
              </span>
            </div>
          ))}
          <div className="flex justify-between text-[#526075] dark:text-[#94A3B8] pt-2 border-t border-[#E2E8F0]/60 dark:border-[#25344D]">
            <span>Subtotal</span>
            <span className="tabular-nums">
              {formatMoney(order.subtotal, order.currency_symbol, order.currency)}
            </span>
          </div>
          {Number(order.discount_total) > 0 && (
            <div className="flex justify-between text-[#2370F4] dark:text-[#60A5FA]">
              <span>Discount</span>
              <span className="tabular-nums">
                -{formatMoney(order.discount_total, order.currency_symbol, order.currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-[#526075] dark:text-[#94A3B8]">
            <span>Shipping</span>
            <span className="tabular-nums">
              {Number(order.shipping_total) > 0
                ? formatMoney(order.shipping_total, order.currency_symbol, order.currency)
                : 'Free / Calculated'}
            </span>
          </div>
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] flex justify-between font-semibold text-base text-[#172337] dark:text-[#F8FAFC]">
            <span>Order Total</span>
            <span className="tabular-nums">
              {formatMoney(order.total, order.currency_symbol, order.currency)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8]">
          <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-1">
            <p className="uppercase tracking-wider font-semibold text-[#172337] dark:text-[#F8FAFC] mb-1">
              Billing Details
            </p>
            <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
              {order.billing.first_name} {order.billing.last_name}
            </p>
            <p>{order.billing.email}</p>
            {order.billing.phone && <p>{order.billing.phone}</p>}
            {order.billing.address_1 && <p>{order.billing.address_1}</p>}
            {(order.billing.city || order.billing.state || order.billing.country) && (
              <p>{[order.billing.city, order.billing.state, order.billing.country].filter(Boolean).join(', ')}</p>
            )}
          </div>
          <OrderShippingSummary order={order} />
        </div>

        <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 text-xs text-[#526075] dark:text-[#94A3B8] space-y-1.5">
          <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">What happens next?</p>
          <p>
            1. Once payment is confirmed, our fulfillment studio prepares and seals your order for tracked dispatch.
          </p>
          <p>
            2. You can monitor live status updates anytime using Order Number <strong>#{order.number}</strong> on the Track Order page.
          </p>
        </div>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md"
          >
            Continue Shopping
          </button>
          <button
            type="button"
            onClick={() =>
              navigate(customer ? `/my-account/view-order/${order.id}` : '/track-order')
            }
            className="px-6 py-3 border border-[#E2E8F0] dark:border-[#25344D] text-sm font-medium rounded-md hover:border-[#172337] dark:hover:border-[#F8FAFC]"
          >
            {customer ? 'View in My Account' : 'Track Order Status'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OrderPayPage({
  orderId,
  orderKey,
}: {
  orderId: number;
  orderKey?: string;
}) {
  const { customer, authLoading, navigate, showToast, refreshCart } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [gateways, setGateways] = useState<PaymentGatewayInfo[]>([]);
  const [eligible, setEligible] = useState(false);
  const [selectedGateway, setSelectedGateway] = useState('bacs');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [inlineNombaSession, setInlineNombaSession] = useState<NombaInlineSession | null>(null);
  const [manualConfirmed, setManualConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autoPay = new URLSearchParams(window.location.search).get('autoPay') === '1';

  useEffect(() => {
    applyPageSeo({
      title: `Pay for Order #${orderId} – Kira Secret Skincare`,
      description: 'Complete secure payment for your existing Kira Secret Skincare order.',
      canonicalPath: `/checkout/order-pay/${orderId}`,
      noIndex: true,
    });
  }, [orderId]);

  const initiateOrderPayRequest = async (
    targetOrderId: number,
    methodId: string
  ): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<
        | {
            action: 'inline_nomba' | 'redirect';
            checkoutLink: string;
            orderReference: string;
            paymentSource?: 'nomba-direct' | 'woocommerce-nomba-gateway';
            order?: OrderRecord;
          }
        | { action: 'manual_instructions'; order: OrderRecord; gateway: PaymentGatewayInfo }
      >(`/api/checkout/order-pay/${targetOrderId}`, {
        method: 'POST',
        body: {
          orderKey,
          paymentMethod: methodId,
        },
      });

      if ((res.action === 'inline_nomba' || res.action === 'redirect') && res.checkoutLink) {
        const safeUrl = isAllowedNombaUrl(res.checkoutLink);
        if (!safeUrl) {
          throw new Error('Gateway returned an invalid payment URL.');
        }
        if (res.order) setOrder(res.order);
        setManualConfirmed(false);
        setInlineNombaSession({
          checkoutLink: safeUrl,
          orderReference: res.orderReference,
          paymentSource: res.paymentSource,
        });
        return;
      }

      if (res.action === 'manual_instructions') {
        setOrder(res.order);
        setInlineNombaSession(null);
        setManualConfirmed(true);
        await refreshCart().catch(() => null);
        showToast('Direct bank transfer details ready — order placed on hold');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setInlineNombaSession(null);
    setManualConfirmed(false);

    const qs = orderKey ? `?key=${encodeURIComponent(orderKey)}` : '';
    apiRequest<{
      order: OrderRecord;
      gateways: PaymentGatewayInfo[];
      eligibleForPayment: boolean;
    }>(`/api/checkout/order-pay/${orderId}${qs}`)
      .then((res) => {
        if (cancelled) return;
        setOrder(res.order);
        const list = res.gateways || [];
        setGateways(list);
        setEligible(Boolean(res.eligibleForPayment));
        const currentMatch = matchGatewayForMethod(list, res.order.payment_method);
        const preferred =
          currentMatch || list.find((g) => g.isDefault) || list.find((g) => g.configured) || list[0];
        if (preferred?.id) setSelectedGateway(preferred.id);

        const isPaidAlready =
          res.order.status === 'processing' || res.order.status === 'completed';

        if (!isPaidAlready && res.eligibleForPayment && autoPay) {
          const preloaded = consumePendingNombaSession(res.order.id);
          if (preloaded) {
            setInlineNombaSession(preloaded);
          } else if (preferred?.id && preferred.id.toLowerCase().includes('nomba')) {
            void initiateOrderPayRequest(res.order.id, preferred.id);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load order payment details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderId, orderKey, customer?.id, authLoading]);

  const checkOrderPaymentStatus = async (silent = false) => {
    if (!order) return;
    if (!silent) setCheckingStatus(true);
    try {
      if (inlineNombaSession?.orderReference) {
        const verifyRes = await apiRequest<{
          verified: boolean;
          status: string;
          message: string;
        }>('/api/payment/nomba/verify', {
          method: 'POST',
          body: {
            orderId: order.id,
            orderReference: inlineNombaSession.orderReference,
            orderKey,
          },
        });
        if (verifyRes.verified) {
          const qs = orderKey ? `?key=${encodeURIComponent(orderKey)}` : '';
          const refreshed = await apiRequest<{
            order: OrderRecord;
            eligibleForPayment: boolean;
          }>(`/api/checkout/order-pay/${order.id}${qs}`);
          setOrder(refreshed.order);
          setEligible(Boolean(refreshed.eligibleForPayment));
          setInlineNombaSession(null);
          await refreshCart().catch(() => null);
          showToast('Payment confirmed!');
          return;
        }
        if (!silent) {
          showToast(verifyRes.message);
        }
        return;
      }

      const qs = orderKey ? `?key=${encodeURIComponent(orderKey)}` : '';
      const refreshed = await apiRequest<{
        order: OrderRecord;
        eligibleForPayment: boolean;
      }>(`/api/checkout/order-pay/${order.id}${qs}`);
      setOrder(refreshed.order);
      setEligible(Boolean(refreshed.eligibleForPayment));
      const paidNow =
        refreshed.order.status === 'processing' || refreshed.order.status === 'completed';
      if (paidNow) {
        setInlineNombaSession(null);
        await refreshCart().catch(() => null);
        showToast('Payment confirmed!');
      } else if (!silent) {
        showToast('Order payment is still awaiting confirmation from Nomba.');
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to check payment status.');
      }
    } finally {
      if (!silent) setCheckingStatus(false);
    }
  };

  useEffect(() => {
    if (!inlineNombaSession || !order) return;
    const timer = window.setInterval(() => {
      void checkOrderPaymentStatus(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [inlineNombaSession?.checkoutLink, order?.id, orderKey]);

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !eligible) return;
    await initiateOrderPayRequest(order.id, selectedGateway);
  };

  if (loading || authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-4 animate-pulse">
        <div className="h-8 w-56 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
        <div className="h-56 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-[#2370F4] dark:text-[#60A5FA] mx-auto" />
        <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
          Order Payment Unavailable
        </h1>
        <p className="text-sm text-[#526075] dark:text-[#94A3B8]">{error}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {!customer && (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/my-account/orders')}
            className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md text-[#172337] dark:text-[#F8FAFC]"
          >
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  if (!order) return null;

  const keyParam = orderKey ? `?key=${encodeURIComponent(orderKey)}` : '';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() =>
            navigate(customer ? `/my-account/view-order/${order.id}` : `/checkout/order-received/${order.id}${keyParam}`)
          }
          className="inline-flex items-center gap-1.5 text-xs text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Order Summary</span>
        </button>
      </div>

      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-5">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">
              Order Payment
            </p>
            <h1 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              Pay for Order #{order.number}
            </h1>
            <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8]">
              Placed {formatDateShort(order.date_created)} · Currency: {order.currency}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block px-2.5 py-1 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC]">
              {formatOrderStatus(order.status)}
            </span>
            <p className="mt-1 text-lg font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {formatMoney(order.total, order.currency_symbol, order.currency)}
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-sm">
          {order.line_items.map((item) => (
            <div key={item.id} className="py-2.5 flex justify-between gap-4">
              <span className="text-[#172337] dark:text-[#F8FAFC]">
                {item.name} × {item.quantity}
              </span>
              <span className="tabular-nums font-medium text-[#172337] dark:text-[#F8FAFC]">
                {formatMoney(item.total, order.currency_symbol, order.currency)}
              </span>
            </div>
          ))}
        </div>

        <OrderShippingSummary order={order} />

        {error && (
          <div
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3.5 rounded-md"
          >
            {error}
          </div>
        )}

        {!eligible ? (
          <div className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-5 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-sm text-[#172337] dark:text-[#F8FAFC]">
                  {order.status === 'processing' || order.status === 'completed'
                    ? 'Payment Confirmed'
                    : 'This order cannot be paid online right now'}
                </p>
                <p className="text-[#526075] dark:text-[#94A3B8]">
                  Current order status is <strong>{formatOrderStatus(order.status)}</strong>.
                  {order.status === 'processing' || order.status === 'completed'
                    ? ' Thank you—your order is confirmed and queued for fulfillment.'
                    : ' Only unpaid pending, failed, or on-hold orders are eligible for payment.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate(`/checkout/order-received/${order.id}${keyParam}`)}
                className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
              >
                View Order Confirmation
              </button>
              <button
                type="button"
                onClick={() => navigate('/my-account/orders')}
                className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md text-[#172337] dark:text-[#F8FAFC]"
              >
                Go to Order History
              </button>
            </div>
          </div>
        ) : inlineNombaSession ? (
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0] dark:border-[#25344D]">
            <NombaRedirectCheckoutPanel
              order={order}
              session={inlineNombaSession}
              checkingStatus={checkingStatus}
              onCheckStatus={() => void checkOrderPaymentStatus(false)}
              onCancel={() => setInlineNombaSession(null)}
            />
          </div>
        ) : (
          <form onSubmit={handlePaySubmit} className="space-y-5 pt-2 border-t border-[#E2E8F0] dark:border-[#25344D]">
            {manualConfirmed && (
              <div
                role="status"
                className="bg-[#ECFDF5] dark:bg-[#142E22] border border-[#A7F3D0] dark:border-[#1E563B] text-[#065F46] dark:text-[#86EFAC] rounded-lg p-4 text-xs flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Direct Bank Transfer Selected — Order #{order.number} On Hold
                    </p>
                    <p className="opacity-90 mt-0.5">
                      Complete your transfer using the account details below and quote Order #{order.number}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/checkout/order-received/${order.id}${keyParam}`)}
                  className="px-3.5 py-2 bg-[#065F46] dark:bg-[#86EFAC] text-white dark:text-[#0B111D] rounded-md font-medium whitespace-nowrap"
                >
                  View Order Confirmation
                </button>
              </div>
            )}

            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
              Select Payment Method
            </h2>
            <div className="space-y-3">
              {gateways.map((gw) => (
                <label
                  key={gw.id}
                  className={`block border rounded-lg p-4 cursor-pointer transition-colors ${
                    selectedGateway === gw.id
                      ? 'border-[#172337] dark:border-[#F8FAFC] bg-[#FFFFFF] dark:bg-[#131C2E]'
                      : 'border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="order-pay-method"
                      value={gw.id}
                      checked={selectedGateway === gw.id}
                      onChange={() => {
                        setSelectedGateway(gw.id);
                        setManualConfirmed(false);
                      }}
                      className="mt-1 accent-[#172337] dark:accent-[#60A5FA]"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC]">
                          {gw.title}
                        </span>
                        {gw.supportedCurrencies && gw.supportedCurrencies.length > 0 && (
                          <span className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
                            {gw.supportedCurrencies.join(' · ')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8]">{gw.description}</p>
                      {selectedGateway === gw.id && gw.instructions && gw.type === 'online-gateway' && (
                        <p className="text-xs text-[#2370F4] dark:text-[#60A5FA] pt-1">
                          {gw.instructions}
                        </p>
                      )}
                      {gw.configurationNotes && (
                        <p className="text-xs text-[#2370F4] dark:text-[#60A5FA]">
                          {gw.configurationNotes}
                        </p>
                      )}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            {(() => {
              const activeGw = matchGatewayForMethod(gateways, selectedGateway);
              const isManual =
                activeGw &&
                (activeGw.type === 'bank_transfer' ||
                  activeGw.type === 'western_union' ||
                  Boolean(activeGw.bankAccounts?.length));
              if (!isManual) return null;
              return (
                <BankTransferDetailsCard
                  order={order}
                  gateway={activeGw}
                  onCopy={showToast}
                />
              );
            })()}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3.5 px-6 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Connecting to Gateway...'
                    : selectedGateway.toLowerCase().includes('nomba')
                      ? `Pay ${formatMoney(order.total, order.currency_symbol, order.currency)} with Nomba`
                      : order.status === 'on-hold' &&
                          matchGatewayForMethod(gateways, order.payment_method)?.id === selectedGateway
                        ? 'Keep Bank Transfer & View Receipt'
                        : 'Confirm Direct Bank Transfer'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function CheckoutPage({ verifyMode = false }: { verifyMode?: boolean }) {
  const {
    cart,
    cartSyncing,
    customer,
    shippingLoading,
    shippingError,
    shippingUnavailableReason,
    calculateShippingRates,
    updateShippingAddress,
    selectShippingMethod,
    applyCoupon,
    refreshCart,
    navigate,
    showToast,
    currency,
    currencies,
    setCurrencyCode,
    formatPrice,
  } = useStore();

  const [gateways, setGateways] = useState<PaymentGatewayInfo[]>([]);
  const [selectedGateway, setSelectedGateway] = useState('bacs');
  const [couponCode, setCouponCode] = useState('');

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [billingDest, setBillingDest] = useState<ShippingDestination>(() => ({
    address_1: cart.billing_address?.address_1 || cart.shipping_address?.address_1 || '',
    address_2: cart.billing_address?.address_2 || cart.shipping_address?.address_2 || '',
    city: cart.shipping_packages?.[0]?.destination?.city || cart.shipping_address?.city || '',
    state: cart.shipping_packages?.[0]?.destination?.state || cart.shipping_address?.state || '',
    postcode: cart.shipping_packages?.[0]?.destination?.postcode || cart.shipping_address?.postcode || '',
    country: cart.shipping_packages?.[0]?.destination?.country || cart.shipping_address?.country || 'NG',
  }));
  const [shipDifferent, setShipDifferent] = useState(false);
  const [shippingDest, setShippingDest] = useState<ShippingDestination>(() => ({
    address_1: cart.shipping_address?.address_1 || '',
    address_2: cart.shipping_address?.address_2 || '',
    city: cart.shipping_packages?.[0]?.destination?.city || cart.shipping_address?.city || '',
    state: cart.shipping_packages?.[0]?.destination?.state || cart.shipping_address?.state || '',
    postcode: cart.shipping_packages?.[0]?.destination?.postcode || cart.shipping_address?.postcode || '',
    country: cart.shipping_packages?.[0]?.destination?.country || cart.shipping_address?.country || 'NG',
  }));
  const [customerNote, setCustomerNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [verifyState, setVerifyState] = useState<{
    loading: boolean;
    verified?: boolean;
    message?: string;
    orderId?: number;
    orderKey?: string;
  }>({ loading: verifyMode });

  useEffect(() => {
    applyPageSeo({
      title: verifyMode ? 'Payment Verification – Kira Secret Skincare' : 'Checkout – Kira Secret Skincare',
      description: 'Complete your order securely with Kira Secret Skincare.',
      canonicalPath: verifyMode ? '/checkout/verify' : '/checkout',
      noIndex: true,
    });
  }, [verifyMode]);

  useEffect(() => {
    if (verifyMode || !cart.items.length) return;
    trackAnalyticsEvent({
      type: 'begin_checkout',
      path: '/checkout',
      quantity: cart.item_count,
      valueNgn: Number(cart.totals.total || cart.totals.subtotal || 0),
    });
  }, [verifyMode]);

  useEffect(() => {
    if (customer) {
      setFirstName((v) => v || customer.first_name || customer.billing.first_name);
      setLastName((v) => v || customer.last_name || customer.billing.last_name);
      setEmail((v) => v || customer.email || customer.billing.email || '');
      setPhone((v) => v || customer.billing.phone || '');
      setBillingDest((prev) => ({
        address_1: prev.address_1 || customer.billing.address_1 || '',
        address_2: prev.address_2 || customer.billing.address_2 || '',
        city: prev.city || customer.billing.city || '',
        state: prev.state || customer.billing.state || '',
        postcode: prev.postcode || customer.billing.postcode || '',
        country: prev.country || customer.billing.country || 'NG',
      }));
      if (customer.shipping?.address_1 || customer.shipping?.city || customer.shipping?.country) {
        setShippingDest((prev) => ({
          address_1: prev.address_1 || customer.shipping.address_1 || '',
          address_2: prev.address_2 || customer.shipping.address_2 || '',
          city: prev.city || customer.shipping.city || '',
          state: prev.state || customer.shipping.state || '',
          postcode: prev.postcode || customer.shipping.postcode || '',
          country: prev.country || customer.shipping.country || 'NG',
        }));
      }
    }
  }, [customer]);

  useEffect(() => {
    apiRequest<{ gateways: PaymentGatewayInfo[] }>('/api/payment/gateways')
      .then((res) => {
        const list = res.gateways || [];
        setGateways(list);
        const preferred =
          list.find((g) => g.isDefault) ||
          list.find((g) => g.configured) ||
          list[0];
        if (preferred?.id) {
          setSelectedGateway(preferred.id);
        }
      })
      .catch(() => null);
  }, []);

  const activeShippingDestination = shipDifferent ? shippingDest : billingDest;

  useEffect(() => {
    if (verifyMode || !cart.items.length || cart.needs_shipping === false) return;
    if (cart.has_calculated_shipping) return;
    const dest = activeShippingDestination;
    if (dest.country && (dest.state || dest.city || dest.country !== 'NG')) {
      void updateShippingAddress({
        shipping: dest,
      }).catch(() => null);
    } else {
      void calculateShippingRates();
    }
  }, [verifyMode, cart.items.length, cart.needs_shipping, cart.has_calculated_shipping]);

  const handleSyncShippingDestination = async (next: ShippingDestination) => {
    try {
      const res = await updateShippingAddress({
        billing: {
          first_name: firstName,
          last_name: lastName,
          email,
          phone,
          ...billingDest,
        },
        shipping: {
          first_name: firstName,
          last_name: lastName,
          ...next,
        },
      });
      if (res.rates.length > 0) {
        showToast('Delivery options updated from WooCommerce');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to calculate shipping rates');
    }
  };

  useEffect(() => {
    if (!verifyMode) return;
    const params = new URLSearchParams(window.location.search);
    const orderId = Number(params.get('orderId') || 0);
    const orderReference = params.get('orderReference') || params.get('reference') || '';
    const orderKey = params.get('key') || '';

    if (!orderId || !orderReference) {
      setVerifyState({
        loading: false,
        verified: false,
        orderId: orderId || undefined,
        orderKey: orderKey || undefined,
        message: 'Missing order verification reference. Orders are never marked paid without server verification.',
      });
      return;
    }

    apiRequest<{ verified: boolean; status: string; message: string }>('/api/payment/nomba/verify', {
      method: 'POST',
      body: { orderId, orderReference, orderKey: orderKey || undefined },
    })
      .then((res) => {
        setVerifyState({
          loading: false,
          verified: res.verified,
          orderId,
          orderKey: orderKey || undefined,
          message: res.message,
        });
      })
      .catch((err) => {
        setVerifyState({
          loading: false,
          verified: false,
          orderId,
          orderKey: orderKey || undefined,
          message: err instanceof Error ? err.message : 'Unable to verify payment.',
        });
      });
  }, [verifyMode]);

  if (verifyMode) {
    const keyQuery = verifyState.orderKey ? `?key=${encodeURIComponent(verifyState.orderKey)}` : '';
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        {verifyState.loading ? (
          <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
            Verifying transaction status with Nomba...
          </p>
        ) : (
          <>
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-[#F4F7FC] dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC]">
              {verifyState.verified ? (
                <CheckCircle2 className="w-6 h-6 text-[#166534] dark:text-[#86EFAC]" />
              ) : (
                <AlertCircle className="w-6 h-6 text-[#991B1B] dark:text-[#FCA5A5]" />
              )}
            </div>
            <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
              {verifyState.verified ? 'Payment Confirmed' : 'Payment Verification Pending'}
            </h1>
            <p className="text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
              {verifyState.message}
            </p>
            <div className="pt-4 flex flex-wrap justify-center gap-3">
              {verifyState.orderId && verifyState.verified && (
                <button
                  type="button"
                  onClick={() => navigate(`/checkout/order-received/${verifyState.orderId}${keyQuery}`)}
                  className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md"
                >
                  View Order Confirmation
                </button>
              )}
              {verifyState.orderId && !verifyState.verified && (
                <button
                  type="button"
                  onClick={() => navigate(`/checkout/order-pay/${verifyState.orderId}${keyQuery}`)}
                  className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md"
                >
                  Retry Payment
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(customer ? '/my-account/orders' : '/shop')}
                className="px-6 py-3 border border-[#E2E8F0] dark:border-[#25344D] text-sm rounded-md text-[#172337] dark:text-[#F8FAFC]"
              >
                {customer ? 'View Orders' : 'Continue Shopping'}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  const needsShipping = cart.needs_shipping !== false;
  const hasValidShipping =
    !needsShipping ||
    (Boolean(cart.has_calculated_shipping) &&
      cart.shipping_rates.length > 0 &&
      Boolean(cart.selected_shipping_rate));

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsShipping && !hasValidShipping) {
      setError(
        shippingUnavailableReason ||
          'Please update your delivery address and select an available shipping method before placing your order.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const res = await apiRequest<{
        order: OrderRecord;
        receiptKey?: string;
        nombaCheckoutLink?: string;
      }>('/api/checkout', {
        method: 'POST',
        timeoutMs: 55000,
        body: {
          billing: {
            first_name: firstName,
            last_name: lastName,
            email,
            phone,
            address_1: billingDest.address_1 || '',
            address_2: billingDest.address_2 || '',
            city: billingDest.city || '',
            state: billingDest.state || '',
            postcode: billingDest.postcode || '',
            country: billingDest.country || 'NG',
          },
          shipping: shipDifferent
            ? {
                first_name: firstName,
                last_name: lastName,
                address_1: shippingDest.address_1 || billingDest.address_1 || '',
                address_2: shippingDest.address_2 || '',
                city: shippingDest.city || billingDest.city || '',
                state: shippingDest.state || billingDest.state || '',
                postcode: shippingDest.postcode || billingDest.postcode || '',
                country: shippingDest.country || billingDest.country || 'NG',
              }
            : undefined,
          shipToDifferentAddress: shipDifferent,
          customerNote,
          paymentMethod: selectedGateway,
          selectedShippingRateId: cart.selected_shipping_rate || undefined,
          currency: currency.code,
        },
      });

      const keyToken = res.receiptKey || res.order.order_key || '';
      await refreshCart();

      if (selectedGateway.toLowerCase().includes('nomba')) {
        const safeUrl = res.nombaCheckoutLink ? isAllowedNombaUrl(res.nombaCheckoutLink) : null;
        if (safeUrl) {
          setPendingNombaSession(res.order.id, {
            checkoutLink: safeUrl,
            orderReference: `WOO-${res.order.id}`,
            paymentSource: 'woocommerce-nomba-gateway',
          });
          window.location.assign(safeUrl);
          return;
        }
        const params = new URLSearchParams();
        if (keyToken) params.set('key', keyToken);
        params.set('autoPay', '1');
        navigate(`/checkout/order-pay/${res.order.id}?${params.toString()}`);
        return;
      }

      const keyQuery = keyToken ? `?key=${encodeURIComponent(keyToken)}` : '';
      navigate(`/checkout/order-received/${res.order.id}${keyQuery}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">Checkout</h1>
          <p className="mt-1 text-sm text-[#526075] dark:text-[#94A3B8]">
            {customer
              ? `Signed in as ${customer.first_name} ${customer.last_name} (${customer.email})`
              : 'Checking out as guest · Have an account? '}
            {!customer && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="underline text-[#172337] dark:text-[#F8FAFC]"
              >
                Sign in
              </button>
            )}
          </p>
        </div>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            Your shopping bag is empty
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md"
          >
            Browse Skincare
          </button>
        </div>
      ) : (
        <form onSubmit={handleCheckoutSubmit} className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-8">
            {error && (
              <div
                role="alert"
                className="bg-[#FEF2F2] dark:bg-[#451A1A] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] text-sm p-4 rounded-md"
              >
                {error}
              </div>
            )}

            <section className="space-y-4">
              <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                Contact &amp; Billing Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <ShippingAddressForm
                embeddedInForm
                requireStreet
                idPrefix="checkout-billing"
                value={billingDest}
                onChange={setBillingDest}
                onSubmit={!shipDifferent ? handleSyncShippingDestination : undefined}
                loading={shippingLoading}
                showSubmitButton={!shipDifferent}
                submitLabel="Update Delivery Address"
              />

              <label className="inline-flex items-center gap-2 text-xs text-[#172337] dark:text-[#F8FAFC] pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shipDifferent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setShipDifferent(checked);
                    if (checked) {
                      void handleSyncShippingDestination(shippingDest);
                    } else {
                      void handleSyncShippingDestination(billingDest);
                    }
                  }}
                  className="accent-[#172337] dark:accent-[#60A5FA]"
                />
                <span>Deliver to a different shipping address</span>
              </label>

              {shipDifferent && (
                <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                    Separate Shipping Address
                  </p>
                  <ShippingAddressForm
                    embeddedInForm
                    requireStreet
                    idPrefix="checkout-shipping"
                    value={shippingDest}
                    onChange={setShippingDest}
                    onSubmit={handleSyncShippingDestination}
                    loading={shippingLoading}
                    submitLabel="Update Delivery Address"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                  Delivery Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Instructions for the courier..."
                  className={inputClass}
                />
              </div>
            </section>

            {/* Dedicated Shipping Methods Section */}
            <section className="space-y-4 pt-6 border-t border-[#E2E8F0] dark:border-[#25344D]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                  Shipping Method
                </h2>
                <button
                  type="button"
                  disabled={shippingLoading}
                  onClick={() => void handleSyncShippingDestination(activeShippingDestination)}
                  className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC] disabled:opacity-50"
                >
                  Recalculate Shipping
                </button>
              </div>
              <ShippingMethodSelector
                cart={cart}
                loading={shippingLoading}
                error={shippingError}
                unavailableReason={shippingUnavailableReason}
                inputNamePrefix="checkout-shipping-method"
                onSelect={(rateId, packageId) => void selectShippingMethod(rateId, packageId)}
                onRetry={() => void handleSyncShippingDestination(activeShippingDestination)}
              />
            </section>

            {/* Payment Gateways */}
            <section className="space-y-4 pt-6 border-t border-[#E2E8F0] dark:border-[#25344D]">
              <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Payment Method</h2>
              <div className="space-y-3">
                {gateways.map((gw) => (
                  <label
                    key={gw.id}
                    className={`block border rounded-lg p-4 cursor-pointer transition-colors ${
                      selectedGateway === gw.id
                        ? 'border-[#172337] dark:border-[#F8FAFC] bg-white dark:bg-[#172337]'
                        : 'border-[#E2E8F0] dark:border-[#25344D] bg-[#F4F7FC]/40 dark:bg-[#131C2E]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="payment-method"
                        value={gw.id}
                        checked={selectedGateway === gw.id}
                        onChange={() => setSelectedGateway(gw.id)}
                        className="mt-1 accent-[#172337] dark:accent-[#60A5FA]"
                      />
                      <div className="space-y-1 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC]">
                            {gw.title}
                          </span>
                          {gw.supportedCurrencies && gw.supportedCurrencies.length > 0 && (
                            <span className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
                              {gw.supportedCurrencies.join(' · ')}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-[#526075] dark:text-[#94A3B8] block">
                          {gw.description}
                        </span>
                        {selectedGateway === gw.id && gw.instructions && (
                          <span className="text-xs text-[#2370F4] dark:text-[#60A5FA] block pt-1">
                            {gw.instructions}
                          </span>
                        )}
                        {gw.configurationNotes && (
                          <span className="text-xs text-[#2370F4] dark:text-[#60A5FA] block">
                            {gw.configurationNotes}
                          </span>
                        )}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          </div>

          {/* Right: Order Summary */}
          <aside className="lg:col-span-5 bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-5 h-fit lg:sticky lg:top-24">
            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Order Summary</h2>

            <ul className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-sm">
              {cart.items.map((item) => (
                <li key={item.key} className="py-3 flex justify-between gap-4">
                  <div>
                    <p className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                      {item.name} × {item.quantity}
                    </p>
                    {item.variation.length > 0 && (
                      <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                        {item.variation.map((v) => v.value).join(' · ')}
                      </p>
                    )}
                  </div>
                  <span className="tabular-nums font-medium shrink-0">
                    {formatPrice(item.line_total, cart.currency.code)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Coupon code"
                className="flex-1 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC]"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!couponCode.trim()) return;
                  try {
                    await applyCoupon(couponCode.trim());
                    setCouponCode('');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Invalid coupon');
                  }
                }}
                className="px-4 py-2 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-xs font-medium rounded-md"
              >
                Apply
              </button>
            </div>

            <ShippingRateSummary cart={cart} shippingLoading={shippingLoading} />

            <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="checkout-settlement-currency"
                  className="font-medium text-[#172337] dark:text-[#F8FAFC]"
                >
                  Settlement Currency
                </label>
                <select
                  id="checkout-settlement-currency"
                  value={currency.code}
                  onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                  className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded px-2.5 py-1.5 text-xs font-medium text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) – {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-start gap-2 text-[#526075] dark:text-[#94A3B8]">
                <Info className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <p>
                  Your order, WooCommerce receipt, and email confirmation will settle directly in{' '}
                  <strong className="text-[#172337] dark:text-[#F8FAFC]">{currency.code}</strong>{' '}
                  (<strong className="tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                    {formatPrice(cart.totals.total, cart.currency.code)}
                  </strong>
                  ).
                </p>
              </div>
            </div>

            {needsShipping && !hasValidShipping && !shippingLoading && (
              <p className="text-xs text-[#2370F4] dark:text-[#60A5FA]">
                Update your delivery address and select a shipping method to complete checkout.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || cartSyncing || shippingLoading || (needsShipping && !hasValidShipping)}
              className="w-full py-3.5 bg-[#2370F4] text-[#FFFFFF] text-sm font-medium rounded-md hover:bg-[#1B5CD1] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Creating Order...' : 'Place Order'}</span>
            </button>
          </aside>
        </form>
      )}
    </div>
  );
}
