import { useEffect, useState } from 'react';
import { Check, RefreshCw, RotateCcw } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/apiClient';
import { clearClientCache } from '../../lib/clientCache';
import { formatMoney } from '../../lib/format';
import type { ShippingConfiguration } from '../../types/commerce';

export function AdminShippingTab({
  adminToken,
  onAuthExpired,
}: {
  adminToken: string;
  onAuthExpired: () => void;
}) {
  const { currency, shippingConfig, refreshShippingConfig, refreshCart, formatPrice, showToast } =
    useStore();

  const [draft, setDraft] = useState<ShippingConfiguration | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  useEffect(() => {
    if (shippingConfig) {
      setDraft(JSON.parse(JSON.stringify(shippingConfig)) as ShippingConfiguration);
    } else {
      void refreshShippingConfig();
    }
  }, [shippingConfig, refreshShippingConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const updated = await apiRequest<ShippingConfiguration>('/api/shipping/config', {
        method: 'PUT',
        body: { rules: draft.rules, zones: draft.zones },
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDraft(updated);
      clearClientCache('shipping:');
      await Promise.all([refreshShippingConfig(), refreshCart()]);
      showToast('Shipping rules and zones saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save shipping configuration';
      if (msg.toLowerCase().includes('verification')) onAuthExpired();
      showToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleImportWoo = async () => {
    setImporting(true);
    setImportSummary(null);
    try {
      const res = await apiRequest<{
        source: 'woocommerce-rest-api' | 'woocommerce-store-api';
        zonesImported: number;
        methodsImported: number;
        configuration: ShippingConfiguration;
      }>('/api/shipping/import-woocommerce', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDraft(res.configuration);
      clearClientCache('shipping:');
      await Promise.all([refreshShippingConfig(), refreshCart()]);
      const summary = `Imported ${res.zonesImported} zones and ${res.methodsImported} carrier methods from ${
        res.source === 'woocommerce-rest-api' ? 'WooCommerce REST API' : 'WooCommerce Store API'
      }.`;
      setImportSummary(summary);
      showToast(summary);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to import WooCommerce shipping';
      if (msg.toLowerCase().includes('verification')) onAuthExpired();
      showToast(msg);
    } finally {
      setImporting(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setImportSummary(null);
    try {
      const reset = await apiRequest<ShippingConfiguration>('/api/shipping/config/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDraft(reset);
      clearClientCache('shipping:');
      await Promise.all([refreshShippingConfig(), refreshCart()]);
      showToast('Shipping configuration restored to defaults');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset shipping settings');
    } finally {
      setResetting(false);
    }
  };

  const updateZoneMethod = (
    zoneId: string,
    methodId: string,
    patch: Partial<ShippingConfiguration['zones'][number]['methods'][number]>
  ) => {
    if (!draft) return;
    setDraft({
      ...draft,
      zones: draft.zones.map((z) =>
        z.id === zoneId
          ? {
              ...z,
              methods: z.methods.map((m) => (m.id === methodId ? { ...m, ...patch } : m)),
            }
          : z
      ),
    });
  };

  const inputClass =
    'w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-sm text-[#1C1917] dark:text-[#F5F1EB] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]';

  if (!draft) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-36 bg-[#F3EFE9] dark:bg-[#1B1815] rounded-xl" />
        <div className="h-48 bg-[#F3EFE9] dark:bg-[#1B1815] rounded-xl" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums">
          {draft.zones.length} regional zones active · Last updated {new Date(draft.updatedAt).toLocaleString()}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportWoo}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#7C5C3E] dark:border-[#C7A07A] bg-[#F3EFE9] dark:bg-[#1B1815] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#E6DFD5] dark:hover:bg-[#2A241E] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${importing ? 'animate-spin' : ''}`} />
            <span>{importing ? 'Importing WooCommerce...' : 'Import from WooCommerce'}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{resetting ? 'Resetting...' : 'Reset Defaults'}</span>
          </button>
        </div>
      </div>

      {importSummary && (
        <div className="bg-[#F3EFE9] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg px-4 py-3 text-xs text-[#1C1917] dark:text-[#F5F1EB] flex items-center justify-between gap-3">
          <span>{importSummary}</span>
          <button
            type="button"
            onClick={() => setImportSummary(null)}
            className="underline text-[#7C5C3E] dark:text-[#C7A07A] shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Global Shipping Rules */}
      <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DFD5] dark:border-[#322C26] pb-4">
          <h3 className="font-display text-xl text-[#1C1917] dark:text-[#F5F1EB]">
            Global Dispatch &amp; Threshold Rules
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.rules.freeShippingEnabled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rules: { ...draft.rules, freeShippingEnabled: e.target.checked },
                })
              }
              className="accent-[#7C5C3E]"
            />
            <span>Enable Free Shipping Threshold</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="adm-ship-threshold" className="font-medium text-[#57534E] dark:text-[#B5ABA0]">
                Free Threshold (NGN)
              </label>
              <span className="text-[#7C5C3E] dark:text-[#C7A07A] tabular-nums">
                {formatMoney(draft.rules.freeShippingThresholdNgn, '₦', 'NGN')}
                {currency.code !== 'NGN' ? ` ≈ ${formatPrice(draft.rules.freeShippingThresholdNgn, 'NGN')}` : ''}
              </span>
            </div>
            <input
              id="adm-ship-threshold"
              type="number"
              min={0}
              step={500}
              value={draft.rules.freeShippingThresholdNgn}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rules: {
                    ...draft.rules,
                    freeShippingThresholdNgn: Math.max(0, Number(e.target.value || 0)),
                  },
                })
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="adm-ship-handling" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Handling Fee (NGN)
            </label>
            <input
              id="adm-ship-handling"
              type="number"
              min={0}
              step={100}
              value={draft.rules.handlingFeeNgn}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rules: {
                    ...draft.rules,
                    handlingFeeNgn: Math.max(0, Number(e.target.value || 0)),
                  },
                })
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="adm-ship-dispatch" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Dispatch Window
            </label>
            <input
              id="adm-ship-dispatch"
              type="text"
              value={draft.rules.estimatedDispatchWindow}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rules: { ...draft.rules, estimatedDispatchWindow: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="adm-ship-packaging" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Packaging Note
            </label>
            <input
              id="adm-ship-packaging"
              type="text"
              value={draft.rules.packagingNote}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rules: { ...draft.rules, packagingNote: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="adm-ship-intl" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              International Notice
            </label>
            <input
              id="adm-ship-intl"
              type="text"
              value={draft.rules.internationalNotice}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  rules: { ...draft.rules, internationalNotice: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Zones Matrix */}
      <div className="space-y-4">
        {draft.zones.map((zone) => (
          <div
            key={zone.id}
            className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-5 space-y-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6DFD5] dark:border-[#322C26] pb-3">
              <h4 className="font-display text-lg text-[#1C1917] dark:text-[#F5F1EB]">{zone.name}</h4>
              <p className="text-xs text-[#57534E] dark:text-[#B5ABA0]">
                {zone.countries.join(', ')}
                {zone.states.length > 0 ? ` · ${zone.states.slice(0, 6).join(', ')}${zone.states.length > 6 ? '…' : ''}` : ' · All states/regions'}
              </p>
            </div>

            <div className="space-y-2.5">
              {zone.methods.map((method) => (
                <div
                  key={method.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3 rounded-lg bg-[#FAF8F5] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26]"
                >
                  <div className="md:col-span-4 space-y-1">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={method.enabled}
                        onChange={(e) =>
                          updateZoneMethod(zone.id, method.id, { enabled: e.target.checked })
                        }
                        className="accent-[#7C5C3E]"
                      />
                      <span>Enabled</span>
                    </label>
                    <input
                      type="text"
                      value={method.name}
                      onChange={(e) =>
                        updateZoneMethod(zone.id, method.id, { name: e.target.value })
                      }
                      aria-label={`Method name for ${method.id}`}
                      className={inputClass}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">
                      Delivery ETA
                    </span>
                    <input
                      type="text"
                      value={method.eta}
                      onChange={(e) =>
                        updateZoneMethod(zone.id, method.id, { eta: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">
                      Base Rate (NGN)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={250}
                      value={method.baseRateNgn}
                      onChange={(e) =>
                        updateZoneMethod(zone.id, method.id, {
                          baseRateNgn: Math.max(0, Number(e.target.value || 0)),
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center md:justify-end pt-2 md:pt-4">
                    <label className="inline-flex items-center gap-2 text-xs text-[#57534E] dark:text-[#B5ABA0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={method.freeAboveThreshold}
                        onChange={(e) =>
                          updateZoneMethod(zone.id, method.id, {
                            freeAboveThreshold: e.target.checked,
                          })
                        }
                        className="accent-[#7C5C3E]"
                      />
                      <span>Free at threshold</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? 'Saving Shipping...' : 'Save Shipping Configuration'}</span>
        </button>
      </div>
    </form>
  );
}
