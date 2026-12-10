import { useCallback, useEffect, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/apiClient';
import { clearClientCache } from '../../lib/clientCache';
import type {
  BankAccountDetail,
  PaymentConfiguration,
  PaymentMethodConfig,
  PaymentMethodType,
} from '../../types/commerce';

interface AdminPaymentConfigResponse {
  configuration: PaymentConfiguration;
  nombaEnv: {
    configured: boolean;
    missingVariables: string[];
  };
}

const CURRENCY_CHOICES = ['NGN', 'USD', 'GBP', 'EUR', 'CAD', 'GHS', 'XAF'];

function methodTypeLabel(type: PaymentMethodType): string {
  switch (type) {
    case 'online-gateway':
      return 'Online Gateway';
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'western_union':
      return 'Western Union Remittance';
    default:
      return 'Custom Payment';
  }
}

export function AdminPaymentsTab({
  adminToken,
  onAuthExpired,
}: {
  adminToken: string;
  onAuthExpired: () => void;
}) {
  const { showToast } = useStore();

  const [draft, setDraft] = useState<PaymentConfiguration | null>(null);
  const [nombaEnv, setNombaEnv] = useState<{ configured: boolean; missingVariables: string[] } | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminPaymentConfigResponse>('/api/payment/admin/config', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDraft(res.configuration);
      setNombaEnv(res.nombaEnv);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load payment configuration';
      if (msg.toLowerCase().includes('verification')) onAuthExpired();
      showToast(msg);
    } finally {
      setLoading(false);
    }
  }, [adminToken, onAuthExpired, showToast]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const updated = await apiRequest<PaymentConfiguration>('/api/payment/config', {
        method: 'PUT',
        body: { methods: draft.methods },
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDraft(updated);
      clearClientCache('payment:');
      showToast('Payment methods configuration saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save payment configuration';
      if (msg.toLowerCase().includes('verification')) onAuthExpired();
      showToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const reset = await apiRequest<PaymentConfiguration>('/api/payment/config/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      setDraft(reset);
      clearClientCache('payment:');
      showToast('Payment configuration restored to defaults');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset payment settings');
    } finally {
      setResetting(false);
    }
  };

  const updateMethod = (methodId: string, patch: Partial<PaymentMethodConfig>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      methods: draft.methods.map((m) => (m.id === methodId ? { ...m, ...patch } : m)),
    });
  };

  const setDefaultMethod = (methodId: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      methods: draft.methods.map((m) => ({
        ...m,
        isDefault: m.id === methodId,
        enabled: m.id === methodId ? true : m.enabled,
      })),
    });
  };

  const toggleCurrency = (methodId: string, code: string) => {
    if (!draft) return;
    const target = draft.methods.find((m) => m.id === methodId);
    if (!target) return;
    const exists = target.supportedCurrencies.includes(code);
    const next = exists
      ? target.supportedCurrencies.filter((c) => c !== code)
      : [...target.supportedCurrencies, code];
    updateMethod(methodId, { supportedCurrencies: next.length ? next : ['NGN'] });
  };

  const addBankAccount = (methodId: string) => {
    if (!draft) return;
    const target = draft.methods.find((m) => m.id === methodId);
    if (!target) return;
    const nextAcct: BankAccountDetail = {
      id: `acct_${Date.now()}`,
      bankName: '',
      accountName: 'Kira Secret Skincare Ltd',
      accountNumber: '',
      currency: 'USD',
      routingOrSwift: '',
    };
    updateMethod(methodId, {
      bankAccounts: [...(target.bankAccounts || []), nextAcct],
    });
  };

  const updateBankAccount = (methodId: string, acctId: string, patch: Partial<BankAccountDetail>) => {
    if (!draft) return;
    const target = draft.methods.find((m) => m.id === methodId);
    if (!target) return;
    updateMethod(methodId, {
      bankAccounts: (target.bankAccounts || []).map((a) =>
        a.id === acctId ? { ...a, ...patch } : a
      ),
    });
  };

  const removeBankAccount = (methodId: string, acctId: string) => {
    if (!draft) return;
    const target = draft.methods.find((m) => m.id === methodId);
    if (!target) return;
    updateMethod(methodId, {
      bankAccounts: (target.bankAccounts || []).filter((a) => a.id !== acctId),
    });
  };

  const handleAddCustomMethod = () => {
    if (!draft) return;
    const nextOrder = draft.methods.reduce((max, m) => Math.max(max, m.sortOrder), 0) + 1;
    const custom: PaymentMethodConfig = {
      id: `custom_${Date.now().toString(36)}`,
      type: 'custom',
      title: 'Custom Offline / Remittance Method',
      description: 'Describe how customers pay via this channel.',
      instructions: 'Include your Order Number when submitting payment.',
      enabled: true,
      isDefault: false,
      sortOrder: nextOrder,
      supportedCurrencies: ['NGN', 'USD'],
    };
    setDraft({ ...draft, methods: [...draft.methods, custom] });
  };

  const handleRemoveMethod = (methodId: string) => {
    if (!draft) return;
    if (draft.methods.length <= 1) {
      showToast('Keep at least one payment method configured');
      return;
    }
    setDraft({
      ...draft,
      methods: draft.methods.filter((m) => m.id !== methodId),
    });
  };

  const inputClass =
    'w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2 text-sm text-[#1C1917] dark:text-[#F5F1EB] placeholder:text-[#8A7F74] dark:placeholder:text-[#8E8479] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]';

  if (loading || !draft) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 bg-[#F3EFE9] dark:bg-[#1B1815] rounded-xl" />
        <div className="h-44 bg-[#F3EFE9] dark:bg-[#1B1815] rounded-xl" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums">
          {draft.methods.filter((m) => m.enabled).length} of {draft.methods.length} methods enabled · Last updated{' '}
          {new Date(draft.updatedAt).toLocaleString()}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddCustomMethod}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Method</span>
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

      {draft.methods.map((method) => (
        <div
          key={method.id}
          className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DFD5] dark:border-[#322C26] pb-3">
            <div>
              <p className="text-xs text-[#7C5C3E] dark:text-[#C7A07A]">
                {methodTypeLabel(method.type)} · {method.id}
              </p>
              <h3 className="font-display text-xl text-[#1C1917] dark:text-[#F5F1EB]">
                {method.title || 'Untitled Method'}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#1C1917] dark:text-[#F5F1EB] font-medium">
                <input
                  type="checkbox"
                  checked={method.enabled}
                  onChange={(e) => updateMethod(method.id, { enabled: e.target.checked })}
                  className="accent-[#7C5C3E]"
                />
                <span>Enabled</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#57534E] dark:text-[#B5ABA0]">
                <input
                  type="radio"
                  name="admin-default-payment"
                  checked={Boolean(method.isDefault)}
                  onChange={() => setDefaultMethod(method.id)}
                  className="accent-[#7C5C3E]"
                />
                <span>Default</span>
              </label>
              {method.type === 'custom' && (
                <button
                  type="button"
                  onClick={() => handleRemoveMethod(method.id)}
                  className="inline-flex items-center gap-1 text-[#991B1B] dark:text-[#FCA5A5] hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-6">
              <label
                htmlFor={`adm-pm-title-${method.id}`}
                className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1"
              >
                Checkout Title
              </label>
              <input
                id={`adm-pm-title-${method.id}`}
                type="text"
                required
                value={method.title}
                onChange={(e) => updateMethod(method.id, { title: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor={`adm-pm-order-${method.id}`}
                className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1"
              >
                Sort Order
              </label>
              <input
                id={`adm-pm-order-${method.id}`}
                type="number"
                min={1}
                max={99}
                value={method.sortOrder}
                onChange={(e) =>
                  updateMethod(method.id, { sortOrder: Math.max(1, Number(e.target.value || 1)) })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="md:col-span-4">
              <span className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1.5">
                Accepted Currencies
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CURRENCY_CHOICES.map((code) => {
                  const active = method.supportedCurrencies.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => toggleCurrency(method.id, code)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                        active
                          ? 'bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] border-[#1C1917] dark:border-[#F5F1EB]'
                          : 'bg-[#FAF8F5] dark:bg-[#1B1815] text-[#57534E] dark:text-[#B5ABA0] border-[#E6DFD5] dark:border-[#322C26]'
                      }`}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`adm-pm-desc-${method.id}`}
                className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1"
              >
                Subtitle
              </label>
              <input
                id={`adm-pm-desc-${method.id}`}
                type="text"
                value={method.description}
                onChange={(e) => updateMethod(method.id, { description: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor={`adm-pm-inst-${method.id}`}
                className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1"
              >
                Instructions
              </label>
              <input
                id={`adm-pm-inst-${method.id}`}
                type="text"
                value={method.instructions}
                onChange={(e) => updateMethod(method.id, { instructions: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {method.type === 'online-gateway' && nombaEnv && (
            <div className="bg-[#FAF8F5] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#1C1917] dark:text-[#F5F1EB]">
                Nomba Server Gateway Secrets
              </span>
              <span
                className={
                  nombaEnv.configured
                    ? 'font-medium text-[#166534] dark:text-[#86EFAC]'
                    : 'font-medium text-[#92400E] dark:text-[#FCD34D]'
                }
              >
                {nombaEnv.configured
                  ? 'Configured via Server Environment'
                  : `Missing: ${nombaEnv.missingVariables.join(', ')}`}
              </span>
            </div>
          )}

          {method.type === 'bank_transfer' && (
            <div className="pt-2 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F5F1EB]">
                  Bank Receiving Accounts
                </span>
                <button
                  type="button"
                  onClick={() => addBankAccount(method.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E6DFD5] dark:border-[#322C26] rounded text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A]"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Account</span>
                </button>
              </div>
              {(method.bankAccounts || []).map((acct) => (
                <div
                  key={acct.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-lg bg-[#FAF8F5] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] items-end"
                >
                  <div className="sm:col-span-3">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">Bank</span>
                    <input
                      type="text"
                      value={acct.bankName}
                      onChange={(e) =>
                        updateBankAccount(method.id, acct.id, { bankName: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">
                      Account Name
                    </span>
                    <input
                      type="text"
                      value={acct.accountName}
                      onChange={(e) =>
                        updateBankAccount(method.id, acct.id, { accountName: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">Number</span>
                    <input
                      type="text"
                      value={acct.accountNumber}
                      onChange={(e) =>
                        updateBankAccount(method.id, acct.id, { accountNumber: e.target.value })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">Curr</span>
                    <input
                      type="text"
                      maxLength={6}
                      value={acct.currency}
                      onChange={(e) =>
                        updateBankAccount(method.id, acct.id, { currency: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">SWIFT</span>
                    <input
                      type="text"
                      value={acct.routingOrSwift || ''}
                      onChange={(e) =>
                        updateBankAccount(method.id, acct.id, { routingOrSwift: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      aria-label={`Remove ${acct.bankName || 'account'}`}
                      onClick={() => removeBankAccount(method.id, acct.id)}
                      className="p-2 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#991B1B] dark:hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {method.type === 'western_union' && method.remittanceDetails && (
            <div className="pt-2 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-3">
              <span className="block text-xs font-semibold text-[#1C1917] dark:text-[#F5F1EB]">
                Western Union Receiver Profile
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Receiver Name
                  </span>
                  <input
                    type="text"
                    value={method.remittanceDetails.receiverName}
                    onChange={(e) =>
                      updateMethod(method.id, {
                        remittanceDetails: {
                          ...method.remittanceDetails!,
                          receiverName: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">City</span>
                  <input
                    type="text"
                    value={method.remittanceDetails.receiverCity}
                    onChange={(e) =>
                      updateMethod(method.id, {
                        remittanceDetails: {
                          ...method.remittanceDetails!,
                          receiverCity: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">Country</span>
                  <input
                    type="text"
                    value={method.remittanceDetails.receiverCountry}
                    onChange={(e) =>
                      updateMethod(method.id, {
                        remittanceDetails: {
                          ...method.remittanceDetails!,
                          receiverCountry: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">
                    Payout Currency
                  </span>
                  <input
                    type="text"
                    value={method.remittanceDetails.payoutCurrency}
                    onChange={(e) =>
                      updateMethod(method.id, {
                        remittanceDetails: {
                          ...method.remittanceDetails!,
                          payoutCurrency: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <span className="block text-[11px] text-[#57534E] dark:text-[#B5ABA0] mb-1">
                  MTCN Instructions
                </span>
                <input
                  type="text"
                  value={method.remittanceDetails.mtcnInstruction}
                  onChange={(e) =>
                    updateMethod(method.id, {
                      remittanceDetails: {
                        ...method.remittanceDetails!,
                        mtcnInstruction: e.target.value,
                      },
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>
          )}
        </div>
      ))}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? 'Saving Payments...' : 'Save Payment Configuration'}</span>
        </button>
      </div>
    </form>
  );
}
