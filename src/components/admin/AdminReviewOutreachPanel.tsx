import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  Play,
  RefreshCw,
  Save,
  TicketPercent,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/apiClient';
import { formatDateShort } from '../../lib/format';

interface OutreachStatusResponse {
  config: {
    enabled: boolean;
    intervalHours: number;
    minDaysAfterOrder: number;
    couponDiscountPercent: number;
    couponExpiryDays: number;
    couponPrefix: string;
    emailSubject: string;
  };
  pluginDiagnostics: {
    checkedAt: string;
    storeUrl: string;
    requiredPluginInstalled: boolean;
    matchedReviewPlugin: string | null;
    recommendedPlugin: {
      name: string;
      slug: string;
      installLocation: string;
      reason: string;
      alternatives: string[];
    };
    detectedPlugins: string[];
    wpMailSmtpDetected: boolean;
    klaviyoDetected: boolean;
    wooRestOrdersAccessible: boolean;
    wooRestError?: string;
    resendConfigured: boolean;
    emailTransportAvailable: 'wordpress-cusrev' | 'resend-api' | 'none';
  };
  metrics: {
    totalVerifiedOrders: number;
    eligiblePendingCount: number;
    skippedAlreadySent: number;
    skippedAlreadyReviewed: number;
    totalSentCount: number;
    totalCouponsIssued: number;
  };
  lastRunAt: string | null;
  lastRunSummary: {
    triggeredBy: 'manual' | 'scheduled';
    ranAt: string;
    eligibleCount: number;
    sentCount: number;
    skippedAlreadySent: number;
    skippedAlreadyReviewed: number;
    failedCount: number;
    blockedReason?: string;
  } | null;
  eligiblePreview: Array<{
    orderId: number;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    productId: number;
    productName: string;
    orderDate: string;
    orderStatus: string;
  }>;
  recentOutreach: Array<{
    id: string;
    orderId: number;
    orderNumber: string;
    customerEmail: string;
    customerName: string;
    productName: string;
    sentAt: string;
    status: 'sent' | 'failed';
    error?: string;
  }>;
  issuedCoupons: Array<{
    code: string;
    email: string;
    discountPercent: number;
    expiresAt: string;
    createdAt: string;
  }>;
}

export function AdminReviewOutreachPanel({
  adminToken,
  onAuthExpired,
}: {
  adminToken: string;
  onAuthExpired: () => void;
}) {
  const { showToast } = useStore();
  const [status, setStatus] = useState<OutreachStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [draftConfig, setDraftConfig] = useState<OutreachStatusResponse['config'] | null>(null);

  const loadStatus = useCallback(
    async (refreshPlugins = false) => {
      setLoading(true);
      try {
        const res = await apiRequest<OutreachStatusResponse>(
          `/api/admin/reviews/outreach${refreshPlugins ? '?refresh=true' : ''}`,
          { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        setStatus(res);
        setDraftConfig(res.config);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load review outreach agent.';
        if (/401|verification/i.test(msg)) onAuthExpired();
        else showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [adminToken, onAuthExpired, showToast]
  );

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftConfig) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ config: OutreachStatusResponse['config'] }>(
        '/api/admin/reviews/outreach/config',
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${adminToken}` },
          body: draftConfig,
        }
      );
      setDraftConfig(res.config);
      showToast('Review outreach agent settings saved');
      void loadStatus(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRunAgent = async () => {
    setRunning(true);
    try {
      const res = await apiRequest<{
        summary: OutreachStatusResponse['lastRunSummary'];
        status: OutreachStatusResponse;
      }>('/api/admin/reviews/outreach/run', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setStatus(res.status);
      setDraftConfig(res.status.config);
      if (res.summary?.blockedReason) {
        showToast(
          res.status.pluginDiagnostics.requiredPluginInstalled
            ? 'CusRev is active on WordPress — trigger bulk reminders in WP Admin or set RESEND_API_KEY'
            : 'Outreach paused: install CusRev on WordPress or set RESEND_API_KEY'
        );
      } else {
        showToast(
          `Outreach completed: ${res.summary?.sentCount || 0} email(s) sent`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to run outreach agent');
    } finally {
      setRunning(false);
    }
  };

  if (loading && !status) {
    return (
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 text-sm text-[#526075] dark:text-[#94A3B8]">
        Inspecting WordPress plugins and verified customer orders...
      </div>
    );
  }

  if (!status || !draftConfig) return null;

  const diag = status.pluginDiagnostics;

  return (
    <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#25344D] pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
            Automated Review &amp; Coupon Agent
          </p>
          <h3 className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
            Verified Customer Review Invitations
          </h3>
          <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8] max-w-2xl">
            Scans previously completed orders for verified buyers who have not yet reviewed their purchase, invites them via email, and generates a single-use reward coupon on verified submission.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadStatus(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-scan WordPress</span>
          </button>
          <button
            type="button"
            disabled={running}
            onClick={handleRunAgent}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2370F4] hover:bg-[#1B5CD1] text-white rounded-md text-xs font-medium disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running Agent...' : 'Run Outreach Agent Now'}</span>
          </button>
        </div>
      </div>

      {/* Live WordPress Plugin Diagnostic */}
      <div
        className={`rounded-lg border p-4 text-xs space-y-2 ${
          diag.requiredPluginInstalled
            ? 'bg-[#ECFDF5]/70 dark:bg-[#14261C]/60 border-[#BBF7D0] dark:border-[#234730] text-[#166534] dark:text-[#86EFAC]'
            : 'bg-[#FFFBEB] dark:bg-[#2A2111] border-[#FDE68A] dark:border-[#5C4314] text-[#92400E] dark:text-[#FCD34D]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {diag.requiredPluginInstalled ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1.5 flex-1">
            <p className="font-semibold text-sm">
              {diag.requiredPluginInstalled
                ? `Detected Review Plugin: ${diag.matchedReviewPlugin}`
                : `Required Plugin Missing on WordPress: Install "${diag.recommendedPlugin.name}"`}
            </p>
            {diag.requiredPluginInstalled ? (
              <p className="leading-relaxed">
                <strong>CusRev is active on WordPress.</strong> To automatically email all previously verified buyers and issue reward coupons: in WordPress Admin go to{' '}
                <strong>Reviews → Settings → Review Reminder</strong> (enable automatic reminders) and{' '}
                <strong>Reviews → Settings → Review for Discount</strong> (configure coupon %), then open{' '}
                <strong>WooCommerce → Orders</strong>, select past Completed orders, and choose{' '}
                <strong>Bulk actions → Send review reminder</strong>.
              </p>
            ) : (
              <p className="leading-relaxed">
                {diag.recommendedPlugin.reason}{' '}
                Install via <strong>{diag.recommendedPlugin.installLocation}</strong> (slug:{' '}
                <code className="font-mono">{diag.recommendedPlugin.slug}</code>). Alternatives:{' '}
                {diag.recommendedPlugin.alternatives.join(', ')}.
              </p>
            )}
            {(!diag.wooRestOrdersAccessible || !diag.resendConfigured) && (
              <p className="leading-relaxed text-[#92400E] dark:text-[#FCD34D]">
                <strong>Optional Storefront-Side Sync:</strong>{' '}
                {!diag.wooRestOrdersAccessible
                  ? `WooCommerce REST order/coupon access is currently inactive (${diag.wooRestError || 'Configure Read/Write Consumer Keys in Secrets'}). `
                  : ''}
                {!diag.resendConfigured
                  ? 'Add RESEND_API_KEY in Secrets if you also want this storefront panel to dispatch emails directly instead of WordPress/CusRev.'
                  : ''}
              </p>
            )}
            <p className="text-[11px] opacity-90">
              Active on WordPress ({diag.storeUrl}): {diag.detectedPlugins.join(', ') || 'none detected'}
              {diag.wpMailSmtpDetected ? ' · WP Mail SMTP ready' : ''}
              {diag.resendConfigured ? ' · Direct Resend email configured' : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
            Verified Orders
          </p>
          <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {status.metrics.totalVerifiedOrders}
          </p>
        </div>
        <div className="border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
            Queued to Invite
          </p>
          <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {status.metrics.eligiblePendingCount}
          </p>
        </div>
        <div className="border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
            Emails Sent
          </p>
          <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {status.metrics.totalSentCount}
          </p>
        </div>
        <div className="border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
            Coupons Issued
          </p>
          <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {status.metrics.totalCouponsIssued}
          </p>
        </div>
      </div>

      {status.lastRunSummary && (
        <div className="text-xs text-[#526075] dark:text-[#94A3B8] border-t border-[#E2E8F0] dark:border-[#25344D] pt-4 space-y-1">
          <p>
            <strong className="text-[#172337] dark:text-[#F8FAFC]">Last Agent Sweep:</strong>{' '}
            {formatDateShort(status.lastRunSummary.ranAt)} ({status.lastRunSummary.triggeredBy}) ·{' '}
            {status.lastRunSummary.eligibleCount} eligible · {status.lastRunSummary.sentCount} sent ·{' '}
            {status.lastRunSummary.skippedAlreadyReviewed} already reviewed
          </p>
          {status.lastRunSummary.blockedReason && (
            <p className="text-[#92400E] dark:text-[#FCD34D]">
              Blocked reason: {status.lastRunSummary.blockedReason}
            </p>
          )}
        </div>
      )}

      {/* Agent Configuration Form */}
      <form
        onSubmit={handleSaveConfig}
        className="border-t border-[#E2E8F0] dark:border-[#25344D] pt-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[#172337] dark:text-[#F8FAFC] cursor-pointer">
            <input
              type="checkbox"
              checked={draftConfig.enabled}
              onChange={(e) => setDraftConfig({ ...draftConfig, enabled: e.target.checked })}
              className="accent-[#2370F4]"
            />
            <span>Automatically check and email eligible verified buyers on schedule</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] rounded-md text-xs font-medium hover:bg-[#172337] hover:text-white dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Agent Settings'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[#526075] dark:text-[#94A3B8] mb-1">
              Sweep Interval (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={draftConfig.intervalHours}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, intervalHours: Number(e.target.value || 24) })
              }
              className="w-full px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#526075] dark:text-[#94A3B8] mb-1">
              Min Days After Order
            </label>
            <input
              type="number"
              min={0}
              max={90}
              value={draftConfig.minDaysAfterOrder}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, minDaysAfterOrder: Number(e.target.value || 0) })
              }
              className="w-full px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#526075] dark:text-[#94A3B8] mb-1">
              Reward Coupon (%)
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={draftConfig.couponDiscountPercent}
              onChange={(e) =>
                setDraftConfig({
                  ...draftConfig,
                  couponDiscountPercent: Number(e.target.value || 10),
                })
              }
              className="w-full px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#526075] dark:text-[#94A3B8] mb-1">
              Coupon Expiry (Days)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={draftConfig.couponExpiryDays}
              onChange={(e) =>
                setDraftConfig({
                  ...draftConfig,
                  couponExpiryDays: Number(e.target.value || 30),
                })
              }
              className="w-full px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC] tabular-nums"
            />
          </div>
        </div>

        <div className="text-xs">
          <label className="block text-[#526075] dark:text-[#94A3B8] mb-1">
            Invitation Email Subject
          </label>
          <input
            type="text"
            value={draftConfig.emailSubject}
            onChange={(e) => setDraftConfig({ ...draftConfig, emailSubject: e.target.value })}
            className="w-full px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC]"
          />
        </div>
      </form>

      {/* Eligible Customers & Recent Outreach */}
      {(status.eligiblePreview.length > 0 ||
        status.recentOutreach.length > 0 ||
        status.issuedCoupons.length > 0) && (
        <div className="border-t border-[#E2E8F0] dark:border-[#25344D] pt-5 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {status.eligiblePreview.length > 0 && (
            <div className="space-y-2">
              <p className="font-semibold text-[#172337] dark:text-[#F8FAFC] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#2370F4]" />
                <span>Eligible Verified Customers ({status.metrics.eligiblePendingCount})</span>
              </p>
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg">
                {status.eligiblePreview.slice(0, 5).map((c) => (
                  <div key={`${c.orderId}-${c.productId}`} className="p-3 flex justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#172337] dark:text-[#F8FAFC] truncate">
                        {c.customerName} · {c.customerEmail}
                      </p>
                      <p className="text-[#526075] dark:text-[#94A3B8] truncate">
                        Order #{c.orderNumber} · {c.productName}
                      </p>
                    </div>
                    <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0">
                      {formatDateShort(c.orderDate)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(status.issuedCoupons.length > 0 || status.recentOutreach.length > 0) && (
            <div className="space-y-2">
              <p className="font-semibold text-[#172337] dark:text-[#F8FAFC] flex items-center gap-1.5">
                <TicketPercent className="w-3.5 h-3.5 text-[#2370F4]" />
                <span>Recent Activity &amp; Reward Coupons</span>
              </p>
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg">
                {status.issuedCoupons.slice(0, 3).map((cp) => (
                  <div key={cp.code} className="p-3 flex justify-between gap-2">
                    <div>
                      <p className="font-mono font-semibold text-[#172337] dark:text-[#F8FAFC]">
                        {cp.code} ({cp.discountPercent}% off)
                      </p>
                      <p className="text-[#526075] dark:text-[#94A3B8]">{cp.email}</p>
                    </div>
                    <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums">
                      Expires {formatDateShort(cp.expiresAt)}
                    </span>
                  </div>
                ))}
                {status.recentOutreach.slice(0, 4).map((o) => (
                  <div key={o.id} className="p-3 flex justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#172337] dark:text-[#F8FAFC] truncate">
                        {o.customerName} ({o.status})
                      </p>
                      <p className="text-[#526075] dark:text-[#94A3B8] truncate">{o.productName}</p>
                    </div>
                    <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0">
                      {formatDateShort(o.sentAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
