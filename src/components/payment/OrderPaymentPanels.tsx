import { useState } from 'react';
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

export function NombaInlineCheckoutPanel({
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
  const [frameLoaded, setFrameLoaded] = useState(false);
  const safeCheckoutUrl = isAllowedNombaUrl(session.checkoutLink);

  if (!safeCheckoutUrl) {
    return null;
  }

  return (
    <div className="border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden bg-white dark:bg-[#172337]">
      <div className="px-4 sm:px-5 py-3.5 bg-[#FFFFFF] dark:bg-[#131C2E] border-b border-[#E2E8F0] dark:border-[#25344D] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
          <div>
            <p className="text-xs font-semibold text-[#172337] dark:text-[#F8FAFC]">
              Nomba Inline Checkout · Order #{order.number}
            </p>
            <p className="text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              Total due: {formatMoney(order.total, order.currency_symbol, order.currency)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={safeCheckoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA]"
          >
            <span>Open in New Tab</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Switch Method
          </button>
        </div>
      </div>

      <div className="relative bg-white min-h-[640px]">
        {!frameLoaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#526075] bg-[#FFFFFF]">
            <Loader2 className="w-5 h-5 animate-spin text-[#2370F4]" />
            <span>Loading Nomba secure payment interface...</span>
          </div>
        )}
        <iframe
          src={safeCheckoutUrl}
          title={`Nomba Checkout for Order #${order.number}`}
          onLoad={() => setFrameLoaded(true)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-top-navigation-by-user-activation"
          className="w-full h-[640px] border-0 bg-white block"
        />
      </div>

      <div className="px-4 sm:px-5 py-3.5 bg-[#FFFFFF] dark:bg-[#131C2E] border-t border-[#E2E8F0] dark:border-[#25344D] flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
          Order confirmation updates automatically once Nomba &amp; WooCommerce verify settlement.
        </p>
        <button
          type="button"
          disabled={checkingStatus}
          onClick={onCheckStatus}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
          <span>{checkingStatus ? 'Checking Verification...' : "I've Completed Payment"}</span>
        </button>
      </div>
    </div>
  );
}
