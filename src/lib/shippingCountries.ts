export interface CountryOption {
  code: string;
  name: string;
}

export const NIGERIAN_STATE_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'AB', label: 'Abia' },
  { code: 'AD', label: 'Adamawa' },
  { code: 'AK', label: 'Akwa Ibom' },
  { code: 'AN', label: 'Anambra' },
  { code: 'BA', label: 'Bauchi' },
  { code: 'BY', label: 'Bayelsa' },
  { code: 'BE', label: 'Benue' },
  { code: 'BO', label: 'Borno' },
  { code: 'CR', label: 'Cross River' },
  { code: 'DE', label: 'Delta' },
  { code: 'EB', label: 'Ebonyi' },
  { code: 'ED', label: 'Edo' },
  { code: 'EK', label: 'Ekiti' },
  { code: 'EN', label: 'Enugu' },
  { code: 'FC', label: 'FCT (Abuja)' },
  { code: 'GO', label: 'Gombe' },
  { code: 'IM', label: 'Imo' },
  { code: 'JI', label: 'Jigawa' },
  { code: 'KD', label: 'Kaduna' },
  { code: 'KN', label: 'Kano' },
  { code: 'KT', label: 'Katsina' },
  { code: 'KE', label: 'Kebbi' },
  { code: 'KO', label: 'Kogi' },
  { code: 'KW', label: 'Kwara' },
  { code: 'LA', label: 'Lagos' },
  { code: 'NA', label: 'Nasarawa' },
  { code: 'NI', label: 'Niger' },
  { code: 'OG', label: 'Ogun' },
  { code: 'ON', label: 'Ondo' },
  { code: 'OS', label: 'Osun' },
  { code: 'OY', label: 'Oyo' },
  { code: 'PL', label: 'Plateau' },
  { code: 'RI', label: 'Rivers' },
  { code: 'SO', label: 'Sokoto' },
  { code: 'TA', label: 'Taraba' },
  { code: 'YO', label: 'Yobe' },
  { code: 'ZA', label: 'Zamfara' },
];

export const SHIPPING_COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'NG', name: 'Nigeria' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'CM', name: 'Cameroon' },
  { code: 'IE', name: 'Ireland' },
  { code: 'FR', name: 'France' },
  { code: 'DE', name: 'Germany' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'BE', name: 'Belgium' },
  { code: 'ES', name: 'Spain' },
  { code: 'IT', name: 'Italy' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'SE', name: 'Sweden' },
  { code: 'NO', name: 'Norway' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'QA', name: 'Qatar' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'OM', name: 'Oman' },
  { code: 'BH', name: 'Bahrain' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'KE', name: 'Kenya' },
  { code: 'UG', name: 'Uganda' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'RW', name: 'Rwanda' },
  { code: 'ZM', name: 'Zambia' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'AU', name: 'Australia' },
  { code: 'JP', name: 'Japan' },
  { code: 'CN', name: 'China' },
  { code: 'IN', name: 'India' },
  { code: 'GH', name: 'Ghana' },
];

export function resolveCountryName(code?: string): string {
  const upper = (code || '').toUpperCase();
  return SHIPPING_COUNTRY_OPTIONS.find((c) => c.code === upper)?.name || upper;
}

export function resolveNigerianStateValue(input?: string): string {
  const raw = (input || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const exactCode = NIGERIAN_STATE_OPTIONS.find((s) => s.code.toLowerCase() === lower);
  if (exactCode) return exactCode.code;
  const exactLabel = NIGERIAN_STATE_OPTIONS.find((s) => s.label.toLowerCase() === lower);
  if (exactLabel) return exactLabel.code;
  const partial = NIGERIAN_STATE_OPTIONS.find(
    (s) => lower.includes(s.label.toLowerCase()) || s.label.toLowerCase().includes(lower)
  );
  return partial ? partial.code : raw;
}
