import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  NIGERIAN_STATE_OPTIONS,
  resolveNigerianStateValue,
  SHIPPING_COUNTRY_OPTIONS,
} from '../../lib/shippingCountries';
import type { ShippingDestination } from '../../types/commerce';

export function ShippingAddressForm({
  value,
  onChange,
  onSubmit,
  loading = false,
  compact = false,
  requireStreet = false,
  embeddedInForm = false,
  submitLabel = 'Update Delivery Address',
  showSubmitButton = true,
  idPrefix = 'shipping',
}: {
  value: ShippingDestination;
  onChange: (next: ShippingDestination) => void;
  onSubmit?: (next: ShippingDestination) => void;
  loading?: boolean;
  compact?: boolean;
  requireStreet?: boolean;
  embeddedInForm?: boolean;
  submitLabel?: string;
  showSubmitButton?: boolean;
  idPrefix?: string;
}) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const countryCode = (value.country || 'NG').toUpperCase();
  const isNigeria = countryCode === 'NG';
  const selectedNgState = isNigeria ? resolveNigerianStateValue(value.state) : value.state || '';

  const inputClass = compact
    ? 'w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]'
    : 'w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]';

  const labelClass = compact
    ? 'block text-[11px] font-medium text-[#526075] dark:text-[#94A3B8] mb-1'
    : 'block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1';

  const triggerUpdate = (override?: ShippingDestination) => {
    const target = override || value;
    const cleanCountry = (target.country || '').trim();
    if (!cleanCountry) {
      setValidationError('Please select a delivery country.');
      return;
    }
    if (requireStreet && !(target.address_1 || '').trim()) {
      setValidationError('Please enter your delivery street address.');
      return;
    }
    if (requireStreet && !(target.city || '').trim()) {
      setValidationError('Please enter your delivery city.');
      return;
    }
    setValidationError(null);
    onSubmit?.(target);
  };

  const fields = (
    <div className="space-y-3">
      {!compact && (
        <>
          <div>
            <label htmlFor={`${idPrefix}-address1`} className={labelClass}>
              Street Address {requireStreet ? '*' : ''}
            </label>
            <input
              id={`${idPrefix}-address1`}
              type="text"
              required={requireStreet}
              value={value.address_1 || ''}
              onChange={(e) => {
                setValidationError(null);
                onChange({ ...value, address_1: e.target.value });
              }}
              placeholder="House number and street name"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor={`${idPrefix}-address2`} className={labelClass}>
              Apartment, Suite, or Landmark (Optional)
            </label>
            <input
              id={`${idPrefix}-address2`}
              type="text"
              value={value.address_2 || ''}
              onChange={(e) => onChange({ ...value, address_2: e.target.value })}
              placeholder="Apartment, floor, or nearby landmark"
              className={inputClass}
            />
          </div>
        </>
      )}

      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-3`}>
        <div>
          <label htmlFor={`${idPrefix}-country`} className={labelClass}>
            Country *
          </label>
          <select
            id={`${idPrefix}-country`}
            aria-label="Shipping country"
            value={countryCode}
            onChange={(e) => {
              const nextCountry = e.target.value;
              const next: ShippingDestination = {
                ...value,
                country: nextCountry,
                state: nextCountry !== countryCode ? '' : value.state,
              };
              setValidationError(null);
              onChange(next);
              if (nextCountry !== 'NG' && onSubmit) {
                onSubmit(next);
              }
            }}
            className={inputClass}
          >
            {SHIPPING_COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-state`} className={labelClass}>
            {isNigeria ? 'State *' : 'State / County / Province'}
          </label>
          {isNigeria ? (
            <select
              id={`${idPrefix}-state`}
              aria-label="Shipping state"
              value={selectedNgState}
              onChange={(e) => {
                const next: ShippingDestination = {
                  ...value,
                  country: 'NG',
                  state: e.target.value,
                };
                setValidationError(null);
                onChange(next);
                if (e.target.value && onSubmit) {
                  onSubmit(next);
                }
              }}
              className={inputClass}
            >
              <option value="">Select Nigerian State</option>
              {NIGERIAN_STATE_OPTIONS.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-state`}
              type="text"
              value={value.state || ''}
              onChange={(e) => {
                setValidationError(null);
                onChange({ ...value, state: e.target.value });
              }}
              onBlur={() => {
                if (onSubmit && value.country) onSubmit(value);
              }}
              placeholder="e.g. NY, London, Ontario"
              className={inputClass}
            />
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-city`} className={labelClass}>
            Town / City {requireStreet ? '*' : ''}
          </label>
          <input
            id={`${idPrefix}-city`}
            type="text"
            required={requireStreet}
            value={value.city || ''}
            onChange={(e) => {
              setValidationError(null);
              onChange({ ...value, city: e.target.value });
            }}
            onBlur={() => {
              if (onSubmit && value.country && (value.state || value.city)) onSubmit(value);
            }}
            placeholder={isNigeria ? 'e.g. Lekki, Ikeja, Abuja' : 'City'}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-postcode`} className={labelClass}>
            Postcode / ZIP {!isNigeria ? '' : '(Optional)'}
          </label>
          <input
            id={`${idPrefix}-postcode`}
            type="text"
            value={value.postcode || ''}
            onChange={(e) => onChange({ ...value, postcode: e.target.value })}
            onBlur={() => {
              if (onSubmit && value.postcode?.trim()) onSubmit(value);
            }}
            placeholder={isNigeria ? 'Optional' : 'e.g. SW1A 1AA / 10001'}
            className={inputClass}
          />
        </div>
      </div>

      {validationError && (
        <p role="alert" className="text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {validationError}
        </p>
      )}

      {showSubmitButton && onSubmit && (
        <div>
          <button
            type={embeddedInForm ? 'button' : 'submit'}
            disabled={loading}
            onClick={embeddedInForm ? () => triggerUpdate() : undefined}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] hover:border-[#172337] dark:hover:border-[#F8FAFC] text-xs font-medium text-[#172337] dark:text-[#F8FAFC] rounded-md transition-colors disabled:opacity-60 ${
              compact ? 'w-full' : ''
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Updating Shipping...' : submitLabel}</span>
          </button>
        </div>
      )}
    </div>
  );

  if (embeddedInForm) {
    return <div>{fields}</div>;
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        triggerUpdate();
      }}
    >
      {fields}
    </form>
  );
}
