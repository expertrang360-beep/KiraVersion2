import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { formatMoney } from '../../lib/format';
import type { OrderRecord, PaymentGatewayInfo } from '../../types/commerce';

export interface NombaInlineSession {
  checkoutLink: string;
  orderReference: string;
  paymentSource?: 'nomba-direct' | 'woocommerce-nomba-gateway';
}

const pendingNombaSessions = new Map<number, NombaInlineSession>();

export function isAllowedNombaUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'pay.nomba.com' || host === 'sandbox.nomba.com' || host.endsWith('.nomba.com')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function setPendingNombaSession(orderId: number, session: NombaInlineSession): void {
  const safeUrl = isAllowedNombaUrl(session.checkoutLink);
  if (!safeUrl) return;
  pendingNombaSessions.set(orderId, {
    ...session,
    checkoutLink: safeUrl,
  });
}

export function consumePendingNombaSession(orderId: number): NombaInlineSession | null {
  const existing = pendingNombaSessions.get(orderId) || null;
  if (existing) pendingNombaSessions.delete(orderId);
  return existing;
}

export function matchGatewayForMethod(
  gateways: PaymentGatewayInfo[],
  methodId?: string
): PaymentGatewayInfo | undefined {
  const target = (methodId || '').toLowerCase();
  if (!target) return undefined;
  return gateways.find(
    (g) =>
      g.id.toLowerCase() === target ||
      ((target === 'bacs' || target === 'bank_transfer') &&
        (g.id.toLowerCase() === 'bacs' ||
          g.id.toLowerCase() === 'bank_transfer' ||
          g.type === 'bank_transfer'))
  );
}

export function BankTransferDetailsCard({
  order,
  gateway,
  onCopy,
}: {
  order: OrderRecord;
  gateway?: PaymentGatewayInfo;
  onCopy: (msg: string) => void;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!gateway) return null;

  const hasAccounts = Boolean(gateway.bankAccounts && gateway.bankAccounts.length > 0);
  const hasRemittance = Boolean(gateway.remittanceDetails);

  const handleCopy = (id: string, value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => null);
    setCopiedId(id);
    onCopy(`${label} copied`);
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 2000);
  };

  return (
    <div className="bg-[#F4F7FC]/80 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 text-xs text-[#172337] dark:text-[#F8FAFC] leading-relaxed space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Building2 className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-sm text-[#172337] dark:text-[#F8FAFC]">
              {gateway.title}
            </p>
            {(gateway.instructions || gateway.description) && (
              <p className="text-[#526075] dark:text-[#94A3B8] mt-1">
                {gateway.instructions || gateway.description}
              </p>
            )}
          </div>
        </div>
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-1.5 text-right shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
            Amount to Pay
          </p>
          <p className="text-sm font-semibold tabular-nums text-[#172337] dark:text-[#F8FAFC]">
            {formatMoney(order.total, order.currency_symbol, order.currency)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5">
        <div>
          <span className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
            Payment Reference / Narration:{' '}
          </span>
          <strong className="font-mono text-sm text-[#172337] dark:text-[#F8FAFC]">
            #{order.number}
          </strong>
        </div>
        <button
          type="button"
          onClick={() => handleCopy('order-ref', String(order.number), 'Order reference')}
          className="inline-flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC] font-medium"
        >
          {copiedId === 'order-ref' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedId === 'order-ref' ? 'Copied' : 'Copy Ref'}</span>
        </button>
      </div>

      {hasAccounts && (
        <div className="space-y-2.5">
          <p className="font-semibold uppercase tracking-wider text-[11px] text-[#2370F4] dark:text-[#60A5FA]">
            Bank Account Details
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {gateway.bankAccounts!.map((acct) => (
              <div
                key={acct.id}
                className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                    {acct.bankName}
                  </p>
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8]">
                    {acct.currency}
                  </span>
                </div>
                <p className="text-[#526075] dark:text-[#94A3B8]">
                  Account Name:{' '}
                  <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                    {acct.accountName}
                  </span>
                </p>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]/60 dark:border-[#25344D]">
                  <span className="font-mono font-semibold text-sm tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                    {acct.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(acct.id, acct.accountNumber, 'Account number')}
                    className="inline-flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC] font-medium"
                  >
                    {copiedId === acct.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === acct.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                {acct.routingOrSwift && (
                  <p className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
                    Supported channels: {acct.routingOrSwift}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {hasRemittance && gateway.remittanceDetails && (
        <div className="space-y-1.5 pt-3 border-t border-[#E2E8F0] dark:border-[#25344D]">
          <p className="font-semibold uppercase tracking-wider text-[11px] text-[#2370F4] dark:text-[#60A5FA]">
            International Remittance &amp; Support
          </p>
          <p>
            Receiver: <strong>{gateway.remittanceDetails.receiverName}</strong> (
            {gateway.remittanceDetails.receiverCity}, {gateway.remittanceDetails.receiverCountry})
          </p>
          {gateway.remittanceDetails.mtcnInstruction && (
            <p className="text-[#526075] dark:text-[#94A3B8]">
              {gateway.remittanceDetails.mtcnInstruction}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function NombaRedirectCheckoutPanel({
  order,
  session,
  checkingStatus,
  onCheckStatus,
  onCancel,
}: {
  order: OrderRecord;
  session: NombaInlineSession;
  checkingStatus: boolean;
  onCheckStatus: () => void;
  onCancel: () => void;
}) {
  const redirectedRef = useRef<string | null>(null);
  const safeCheckoutUrl = isAllowedNombaUrl(session.checkoutLink);

  useEffect(() => {
    if (!safeCheckoutUrl || redirectedRef.current === safeCheckoutUrl) return;
    redirectedRef.current = safeCheckoutUrl;
    const timer = window.setTimeout(() => {
      try {
        window.location.assign(safeCheckoutUrl);
      } catch {
        // Fallback link button remains visible below
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [safeCheckoutUrl]);

  if (!safeCheckoutUrl) {
    return null;
  }

  return (
    <div className="border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden bg-white dark:bg-[#172337] p-6 sm:p-8 text-center space-y-5">
      <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#2370F4]/10 dark:bg-[#2370F4]/20 text-[#2370F4] dark:text-[#60A5FA]">
        <ShieldCheck className="w-6 h-6" />
      </div>

      <div className="space-y-2 max-w-md mx-auto">
        <p className="text-xs uppercase tracking-[0.14em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
          Full-Page Secure Checkout
        </p>
        <h3 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
          Redirecting to Nomba Payment Page
        </h3>
        <p className="text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
          Complete your payment of{' '}
          <strong className="text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {formatMoney(order.total, order.currency_symbol, order.currency)}
          </strong>{' '}
          for Order <strong>#{order.number}</strong> on Nomba&apos;s full-screen checkout page. You will return here automatically once payment finishes.
        </p>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-[#526075] dark:text-[#94A3B8]">
        <Loader2 className="w-4 h-4 animate-spin text-[#2370F4] dark:text-[#60A5FA]" />
        <span>Opening secure payment page...</span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <a
          href={safeCheckoutUrl}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-sm font-semibold rounded-md transition-colors"
        >
          <span>Continue to Nomba Checkout</span>
          <ExternalLink className="w-4 h-4" />
        </a>
        <button
          type="button"
          disabled={checkingStatus}
          onClick={onCheckStatus}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
          <span>{checkingStatus ? 'Checking...' : "I've Completed Payment"}</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-3 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
        >
          Switch Method
        </button>
      </div>

      <p className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
        If redirection doesn&apos;t start automatically, click <strong>Continue to Nomba Checkout</strong> above.
      </p>
    </div>
  );
}
