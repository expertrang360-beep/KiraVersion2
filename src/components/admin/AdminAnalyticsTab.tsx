import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Globe,
  RefreshCw,
  Save,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { initAnalyticsConfig } from '../../lib/analytics';
import { apiRequest } from '../../lib/apiClient';
import { formatDateShort } from '../../lib/format';
import type { AdminAnalyticsSnapshot, PublicAnalyticsConfig } from '../../types/commerce';

export function AdminAnalyticsTab({
  adminToken,
  onAuthExpired,
}: {
  adminToken: string;
  onAuthExpired: () => void;
}) {
  const { formatPrice, showToast } = useStore();
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [snapshot, setSnapshot] = useState<AdminAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [gaMeasurementId, setGaMeasurementId] = useState('');
  const [googleSiteVerification, setGoogleSiteVerification] = useState('');

  const loadAnalytics = useCallback(
    async (days = rangeDays) => {
      if (!adminToken) return;
      setLoading(true);
      try {
        const data = await apiRequest<AdminAnalyticsSnapshot>(
          `/api/admin/analytics?days=${days}`,
          { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        setSnapshot(data);
        setTrackingEnabled(data.config.trackingEnabled);
        setGaMeasurementId(data.config.gaMeasurementId || '');
        setGoogleSiteVerification(data.config.googleSiteVerification || '');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load storefront analytics';
        if (msg.toLowerCase().includes('verification')) onAuthExpired();
        showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [adminToken, onAuthExpired, rangeDays, showToast]
  );

  useEffect(() => {
    void loadAnalytics(rangeDays);
  }, [loadAnalytics, rangeDays]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest<PublicAnalyticsConfig>('/api/admin/analytics/config', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          trackingEnabled,
          gaMeasurementId: gaMeasurementId.trim(),
          googleSiteVerification: googleSiteVerification.trim(),
        },
      });
      setTrackingEnabled(updated.trackingEnabled);
      setGaMeasurementId(updated.gaMeasurementId);
      setGoogleSiteVerification(updated.googleSiteVerification);
      await initAnalyticsConfig(true);
      await loadAnalytics(rangeDays);
      showToast('Search Console & Analytics settings saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save analytics settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-[#F4F7FC] dark:bg-[#131C2E]" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-[#F4F7FC] dark:bg-[#131C2E]" />
      </div>
    );
  }

  const maxDailyViews = Math.max(
    1,
    ...(snapshot?.dailySeries.map((d) => Math.max(d.pageViews, d.searches, d.addToCarts)) || [1])
  );
  const totalDevices = Math.max(
    1,
    (snapshot?.deviceBreakdown.mobile || 0) +
      (snapshot?.deviceBreakdown.tablet || 0) +
      (snapshot?.deviceBreakdown.desktop || 0)
  );

  const inputClass =
    'w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2 text-sm text-[#172337] dark:text-[#F8FAFC] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  return (
    <div className="space-y-6">
      {/* Period Selector & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg">
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                rangeDays === days
                  ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
              }`}
            >
              Last {days} Days
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics(rangeDays)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Metrics</span>
        </button>
      </div>

      {/* Primary KPI Grid */}
      {snapshot && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5">
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">Page Views / Sessions</p>
            <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {snapshot.summary.pageViews.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              {snapshot.summary.uniqueSessions.toLocaleString()} unique sessions
            </p>
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5">
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">Product Searches</p>
            <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {snapshot.summary.searches.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              {snapshot.summary.zeroResultSearches} zero-result queries
            </p>
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5">
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">Add-to-Bag Actions</p>
            <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {snapshot.summary.addToCarts.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              {snapshot.summary.checkoutsStarted} checkouts started
            </p>
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5">
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">Store Orders ({rangeDays}d)</p>
            <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {snapshot.summary.purchases.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              {snapshot.summary.conversionRatePct}% visit conversion
            </p>
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 col-span-2 lg:col-span-1">
            <p className="text-xs text-[#526075] dark:text-[#94A3B8]">Gross Revenue ({rangeDays}d)</p>
            <p className="mt-1 font-display text-2xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
              {formatPrice(Math.max(snapshot.summary.wooRevenueNgn, snapshot.summary.trackedRevenueNgn), 'NGN')}
            </p>
            <p className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums">
              AOV {formatPrice(snapshot.summary.averageOrderValueNgn, 'NGN')}
            </p>
          </div>
        </div>
      )}

      {/* Daily Activity & Conversion Funnel */}
      {snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
                  <span>Daily Traffic &amp; Intent</span>
                </h2>
                <p className="text-xs text-[#526075] dark:text-[#94A3B8] mt-0.5">
                  Page views, product searches, and cart additions over the last {rangeDays} days.
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[#526075] dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2370F4]" />
                  Views
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#172337] dark:bg-[#94A3B8]" />
                  Bag Adds
                </span>
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-end gap-1.5 h-44 border-b border-[#E2E8F0] dark:border-[#25344D] pb-2">
                {snapshot.dailySeries.map((day) => {
                  const viewPct = Math.round((day.pageViews / maxDailyViews) * 100);
                  const bagPct = Math.round((day.addToCarts / maxDailyViews) * 100);
                  return (
                    <div
                      key={day.date}
                      title={`${day.label}: ${day.pageViews} views, ${day.searches} searches, ${day.addToCarts} add-to-bag, ${day.orders} orders`}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0 group"
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 h-full">
                        <div
                          className="w-1/2 max-w-[14px] bg-[#2370F4]/85 group-hover:bg-[#2370F4] rounded-t-xs transition-all"
                          style={{ height: `${day.pageViews > 0 ? Math.max(6, viewPct) : 2}%` }}
                        />
                        <div
                          className="w-1/2 max-w-[14px] bg-[#172337]/75 dark:bg-[#94A3B8]/80 rounded-t-xs transition-all"
                          style={{ height: `${day.addToCarts > 0 ? Math.max(6, bagPct) : 2}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[11px] text-[#526075] dark:text-[#94A3B8] pt-2 tabular-nums">
                <span>{snapshot.dailySeries[0]?.label}</span>
                <span>{snapshot.dailySeries[Math.floor(snapshot.dailySeries.length / 2)]?.label}</span>
                <span>{snapshot.dailySeries[snapshot.dailySeries.length - 1]?.label}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
              <span>Conversion Funnel</span>
            </h2>

            <div className="space-y-3">
              {snapshot.funnel.map((step) => (
                <div key={step.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                      {step.stage}
                    </span>
                    <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums">
                      {step.count.toLocaleString()} ({step.pctOfTop}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F4F7FC] dark:bg-[#131C2E] overflow-hidden">
                    <div
                      className="h-full bg-[#2370F4] rounded-full transition-all"
                      style={{ width: `${Math.max(step.count > 0 ? 4 : 0, step.pctOfTop)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-xs">
              <span className="text-[#526075] dark:text-[#94A3B8]">WhatsApp Concierge Clicks</span>
              <span className="font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                {snapshot.summary.whatsappClicks.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Search Engine Queries & Top Viewed Products */}
      {snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between">
              <h2 className="font-display text-lg text-[#172337] dark:text-[#F8FAFC] flex items-center gap-2">
                <Search className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
                <span>Site Search Terms</span>
              </h2>
              <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                Top {snapshot.topSearches.length} queries
              </span>
            </div>

            {snapshot.topSearches.length === 0 ? (
              <div className="p-6 text-xs text-[#526075] dark:text-[#94A3B8]">
                No customer search queries recorded in this window yet. Searches from the header bar and shop catalog will appear here automatically.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                {snapshot.topSearches.map((item) => (
                  <div
                    key={item.query}
                    className="px-6 py-3 flex items-center justify-between text-xs gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#172337] dark:text-[#F8FAFC] truncate">
                        &ldquo;{item.query}&rdquo;
                      </p>
                      <p className="text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        Avg {item.avgResults} results
                        {item.zeroResultCount > 0 ? ` · ${item.zeroResultCount} empty hits` : ''}
                      </p>
                    </div>
                    <span className="font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums shrink-0">
                      {item.count} searches
                    </span>
                  </div>
                ))}
              </div>
            )}

            {snapshot.zeroResultQueries.length > 0 && (
              <div className="px-6 py-4 bg-[#FFFBEB]/60 dark:bg-[#292012]/40 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-2">
                <p className="text-xs font-semibold text-[#92400E] dark:text-[#FCD34D]">
                  Catalog Gaps (Zero-Result Searches)
                </p>
                <div className="space-y-1">
                  {snapshot.zeroResultQueries.map((q) => (
                    <div key={q.query} className="flex justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
                      <span>&ldquo;{q.query}&rdquo;</span>
                      <span className="tabular-nums">
                        {q.count}× · {formatDateShort(q.lastSearchedAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between">
              <h2 className="font-display text-lg text-[#172337] dark:text-[#F8FAFC]">
                Most Engaged Formulations
              </h2>
              <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                Views &amp; Cart Adds
              </span>
            </div>

            {snapshot.topProducts.length === 0 ? (
              <div className="p-6 text-xs text-[#526075] dark:text-[#94A3B8]">
                Product views and bag additions will populate here as shoppers browse product pages.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                {snapshot.topProducts.map((prod) => (
                  <div
                    key={prod.productId}
                    className="px-6 py-3 flex items-center justify-between text-xs gap-3"
                  >
                    <span className="font-medium text-[#172337] dark:text-[#F8FAFC] truncate">
                      {prod.name}
                    </span>
                    <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0">
                      {prod.views} views · {prod.addToCarts} bag
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Traffic Sources, Top Pages, Device Mix & Payment Share */}
      {snapshot && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-lg text-[#172337] dark:text-[#F8FAFC]">Top Pages</h3>
            {snapshot.topPages.length === 0 ? (
              <p className="text-xs text-[#526075] dark:text-[#94A3B8]">No pageviews recorded yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {snapshot.topPages.slice(0, 6).map((pg) => (
                  <div key={pg.path} className="flex items-center justify-between gap-2">
                    <span className="text-[#172337] dark:text-[#F8FAFC] truncate font-mono">
                      {pg.path}
                    </span>
                    <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0">
                      {pg.views}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-lg text-[#172337] dark:text-[#F8FAFC]">
              Traffic Sources &amp; Devices
            </h3>
            <div className="space-y-2 text-xs">
              {(snapshot.topReferrers.length > 0
                ? snapshot.topReferrers.slice(0, 4)
                : [{ source: 'Direct / Type-in', visits: snapshot.summary.uniqueSessions }]
              ).map((ref) => (
                <div key={ref.source} className="flex items-center justify-between gap-2">
                  <span className="text-[#172337] dark:text-[#F8FAFC] truncate">{ref.source}</span>
                  <span className="text-[#526075] dark:text-[#94A3B8] tabular-nums">
                    {ref.visits} sessions
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="p-2 rounded bg-[#F4F7FC] dark:bg-[#131C2E]">
                <p className="text-[#526075] dark:text-[#94A3B8]">Mobile</p>
                <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                  {Math.round((snapshot.deviceBreakdown.mobile / totalDevices) * 100)}%
                </p>
              </div>
              <div className="p-2 rounded bg-[#F4F7FC] dark:bg-[#131C2E]">
                <p className="text-[#526075] dark:text-[#94A3B8]">Desktop</p>
                <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                  {Math.round((snapshot.deviceBreakdown.desktop / totalDevices) * 100)}%
                </p>
              </div>
              <div className="p-2 rounded bg-[#F4F7FC] dark:bg-[#131C2E]">
                <p className="text-[#526075] dark:text-[#94A3B8]">Tablet</p>
                <p className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                  {Math.round((snapshot.deviceBreakdown.tablet / totalDevices) * 100)}%
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-lg text-[#172337] dark:text-[#F8FAFC]">
              Payment Channel Share
            </h3>
            {snapshot.paymentChannelMix.length === 0 ? (
              <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                Payment breakdown appears once orders are placed.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {snapshot.paymentChannelMix.map((ch) => (
                  <div key={ch.method} className="flex items-center justify-between gap-2">
                    <span className="text-[#172337] dark:text-[#F8FAFC] truncate">
                      {ch.method} ({ch.orders})
                    </span>
                    <span className="font-medium text-[#172337] dark:text-[#F8FAFC] tabular-nums shrink-0">
                      {formatPrice(ch.revenueNgn, 'NGN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search Engine Indexing & Google Analytics 4 Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveConfig}
          className="lg:col-span-7 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" />
              <span>Google Analytics 4 &amp; Search Console</span>
            </h2>
            <p className="text-xs text-[#526075] dark:text-[#94A3B8] mt-1">
              Connect your Google Analytics 4 stream and verify site ownership with Google Search Console for search indexing reports.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172337] dark:text-[#F8FAFC] cursor-pointer">
            <input
              type="checkbox"
              checked={trackingEnabled}
              onChange={(e) => setTrackingEnabled(e.target.checked)}
              className="accent-[#2370F4]"
            />
            <span>Enable storefront conversion &amp; search analytics collection</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="adm-ga-id"
                className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
              >
                GA4 Measurement ID (optional)
              </label>
              <input
                id="adm-ga-id"
                type="text"
                value={gaMeasurementId}
                onChange={(e) => setGaMeasurementId(e.target.value)}
                placeholder="G-XXXXXXXXXX"
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label
                htmlFor="adm-gsc-token"
                className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1"
              >
                Google Site Verification Code
              </label>
              <input
                id="adm-gsc-token"
                type="text"
                value={googleSiteVerification}
                onChange={(e) => setGoogleSiteVerification(e.target.value)}
                placeholder="Verification token or full meta tag"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] rounded-md text-xs font-medium hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save SEO & Analytics'}</span>
            </button>
          </div>
        </form>

        {snapshot && (
          <div className="lg:col-span-5 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
              Search Engine Crawler Endpoints
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-[#E2E8F0] dark:border-[#25344D]">
                <span className="flex items-center gap-2 text-[#172337] dark:text-[#F8FAFC]">
                  <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                  <span>XML Sitemap ({snapshot.seoHealth.sitemapUrlCount} URLs)</span>
                </span>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA] hover:underline"
                >
                  <span>/sitemap.xml</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#E2E8F0] dark:border-[#25344D]">
                <span className="flex items-center gap-2 text-[#172337] dark:text-[#F8FAFC]">
                  <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                  <span>Crawler Directives</span>
                </span>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA] hover:underline"
                >
                  <span>/robots.txt</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#E2E8F0] dark:border-[#25344D]">
                <span className="flex items-center gap-2 text-[#172337] dark:text-[#F8FAFC]">
                  <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                  <span>Browser OpenSearch</span>
                </span>
                <a
                  href="/opensearch.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA] hover:underline"
                >
                  <span>/opensearch.xml</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex items-center justify-between py-2">
                <span className="text-[#526075] dark:text-[#94A3B8]">Canonical Store URL</span>
                <span className="font-mono text-[#172337] dark:text-[#F8FAFC]">
                  {snapshot.seoHealth.siteUrl}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
