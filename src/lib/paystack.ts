// Paystack integration helpers

export const PAYSTACK_PUBLIC_KEY =
  import.meta.env.VITE_PAYSTACK_PUBLIC_KEY || '';

export const isPaystackConfigured = (): boolean =>
  !!PAYSTACK_PUBLIC_KEY &&
  !PAYSTACK_PUBLIC_KEY.includes('pk_test_xxx') &&
  PAYSTACK_PUBLIC_KEY.length > 10;

/** Convert a decimal currency amount to kobo/pesewas/cents (Paystack always works in minor units) */
export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

/** Generate a unique transaction reference */
export function generateReference(prefix = 'QF'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export type PaystackCurrency = 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'USD';

export const SUPPORTED_PAYSTACK_CURRENCIES: readonly PaystackCurrency[] = [
  'GHS',
  'NGN',
  'KES',
  'ZAR',
  'USD',
];

export function isPaystackSupportedCurrency(currency?: string | null): boolean {
  const code = (currency || '').trim().toUpperCase();
  return (SUPPORTED_PAYSTACK_CURRENCIES as readonly string[]).includes(code);
}

export interface PaystackCurrencyCheckResult {
  ok: boolean;
  currency?: PaystackCurrency;
  error?: string;
}

export function resolvePaystackCheckoutCurrency(
  currency?: string | null
): PaystackCurrencyCheckResult {
  const code = (currency || 'GHS').trim().toUpperCase();
  if (isPaystackSupportedCurrency(code)) {
    return { ok: true, currency: code as PaystackCurrency };
  }
  return {
    ok: false,
    error: `Currency "${code}" is not supported by Paystack checkout. Switch your currency to GHS, NGN, KES, ZAR, or USD in Settings before paying to avoid amount mismatch.`,
  };
}

/** Map supported currency codes to Paystack-supported codes (never silently converts unsupported currencies) */
export function toPstackCurrency(currency: string): PaystackCurrency {
  const res = resolvePaystackCheckoutCurrency(currency);
  if (!res.ok || !res.currency) {
    throw new Error(res.error || 'Unsupported Paystack currency.');
  }
  return res.currency;
}

export interface PaystackOptions {
  key: string;
  email: string;
  amount: number; // in minor units (kobo)
  currency: PaystackCurrency;
  ref: string;
  metadata?: Record<string, unknown>;
  onSuccess: (reference: string) => void;
  onClose: () => void;
}

/** Load Paystack inline JS and open the popup */
export function openPaystackPopup(opts: PaystackOptions): void {
  // Lazy-load Paystack inline script if not already present
  if (!window.PaystackPop) {
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    script.onload = () => _openPop(opts);
    document.head.appendChild(script);
  } else {
    _openPop(opts);
  }
}

function _openPop(opts: PaystackOptions): void {
  if (!window.PaystackPop) return;
  const handler = window.PaystackPop.setup({
    key: opts.key,
    email: opts.email,
    amount: opts.amount,
    currency: opts.currency,
    ref: opts.ref,
    metadata: opts.metadata || {},
    callback: (response: { reference: string }) => {
      opts.onSuccess(response.reference);
    },
    onClose: opts.onClose,
  });
  handler.openIframe();
}

// Augment global window for Paystack types
declare global {
  interface Window {
    PaystackPop?: {
      setup: (opts: {
        key: string;
        email: string;
        amount: number;
        currency: string;
        ref: string;
        metadata?: Record<string, unknown>;
        callback: (res: { reference: string }) => void;
        onClose: () => void;
      }) => { openIframe: () => void };
    };
  }
}
