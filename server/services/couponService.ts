import { assertWooConfiguredInProd, isDevFixtureMode } from '../config';
import { wooRestRequest } from '../httpClient';
import { sanitizePlainText } from '../security';

export interface CouponValidationResult {
  valid: boolean;
  code: string;
  discountType?: string;
  amount?: string;
  message: string;
}

export async function validateCouponCode(code: string): Promise<CouponValidationResult> {
  assertWooConfiguredInProd();
  const cleanCode = sanitizePlainText(code, 50).toUpperCase();
  if (!cleanCode) {
    return { valid: false, code: '', message: 'Please enter a coupon code.' };
  }

  if (isDevFixtureMode()) {
    if (cleanCode === 'WELCOME10') {
      return {
        valid: true,
        code: 'WELCOME10',
        discountType: 'percent',
        amount: '10',
        message: 'Development fixture coupon WELCOME10 (10% off) validated.',
      };
    }
    return {
      valid: false,
      code: cleanCode,
      message: 'Coupon not found in development fixture mode (try WELCOME10).',
    };
  }

  const { data } = await wooRestRequest<
    Array<{
      id: number;
      code: string;
      discount_type: string;
      amount: string;
      date_expires: string | null;
    }>
  >('coupons', {
    query: { code: cleanCode },
  });

  if (!data.length) {
    return { valid: false, code: cleanCode, message: 'This coupon code is invalid or expired.' };
  }

  const coupon = data[0];
  if (coupon.date_expires && new Date(coupon.date_expires).getTime() < Date.now()) {
    return { valid: false, code: cleanCode, message: 'This coupon code has expired.' };
  }

  return {
    valid: true,
    code: coupon.code,
    discountType: coupon.discount_type,
    amount: coupon.amount,
    message: 'Coupon validated by WooCommerce.',
  };
}
