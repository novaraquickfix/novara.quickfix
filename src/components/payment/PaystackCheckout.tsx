import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, CreditCard, Building2, Smartphone, Wifi, ChevronRight,
  Shield, Loader2, CheckCircle2,
} from 'lucide-react';
import {
  openPaystackPopup, generateReference, toMinorUnits,
  resolvePaystackCheckoutCurrency, PAYSTACK_PUBLIC_KEY, isPaystackConfigured,
} from '../../lib/paystack';
import type { PaymentMethod } from '../../types/payment';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  amount: number;        // in display currency (e.g. NGN 15000)
  currency: string;      // e.g. 'NGN'
  email: string;
  jobTitle: string;
  escrowId: string;
  paymentType: '70_deposit' | '30_balance';
  onSuccess: (reference: string, method: PaymentMethod) => void;
}

const METHODS: { id: PaymentMethod; label: string; sub: string; icon: React.ReactNode; color: string }[] = [
  {
    id: 'card',
    label: 'Debit / Credit Card',
    sub: 'Visa, Mastercard, Verve',
    icon: <CreditCard className="w-4 h-4" />,
    color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/30',
  },
  {
    id: 'bank_transfer',
    label: 'Bank Transfer',
    sub: 'Get a virtual account — instant',
    icon: <Building2 className="w-4 h-4" />,
    color: 'text-green-600 bg-green-50 dark:bg-green-900/30',
  },
  {
    id: 'ussd',
    label: 'USSD',
    sub: 'Dial *737# or *822# to pay',
    icon: <Smartphone className="w-4 h-4" />,
    color: 'text-orange-600 bg-orange-50 dark:bg-orange-900/30',
  },
  {
    id: 'mobile_money',
    label: 'Mobile Money',
    sub: 'MTN MoMo, M-Pesa, Airtel',
    icon: <Wifi className="w-4 h-4" />,
    color: 'text-purple-600 bg-purple-50 dark:bg-purple-900/30',
  },
];

function fmt(currency: string, amount: number): string {
  return `${currency || 'GHS'} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

export default function PaystackCheckout({
  isOpen, onClose, amount, currency, email,
  jobTitle, escrowId, paymentType, onSuccess,
}: Props) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('card');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const label = paymentType === '70_deposit' ? '70% Deposit' : '30% Balance';
  const currencyCheck = resolvePaystackCheckoutCurrency(currency);

  const handlePay = () => {
    setError('');
    if (!currencyCheck.ok) {
      setError(currencyCheck.error || 'Unsupported payment currency.');
      return;
    }
    setLoading(true);

    const ref = generateReference('QF');

    if (!isPaystackConfigured()) {
      // TEST MODE: simulate success after 1.2s (no real key needed for demo)
      setTimeout(() => {
        setLoading(false);
        onSuccess(`TEST-${ref}`, selectedMethod);
      }, 1200);
      return;
    }

    openPaystackPopup({
      key: PAYSTACK_PUBLIC_KEY,
      email,
      amount: toMinorUnits(amount),
      currency: currencyCheck.currency,
      ref,
      metadata: {
        escrow_id: escrowId,
        job_title: jobTitle,
        payment_type: paymentType,
        method: selectedMethod,
      },
      onSuccess: (reference) => {
        setLoading(false);
        onSuccess(reference, selectedMethod);
      },
      onClose: () => {
        setLoading(false);
        setError('Payment was cancelled. Try again when ready.');
      },
    });
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Sheet */}
        <motion.div
          initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 300 }}
          className="relative w-full sm:max-w-sm max-h-[92dvh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        >
          {/* Header (pinned) */}
          <div className="shrink-0 px-5 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-white dark:bg-gray-900">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-green-50 dark:bg-green-900/30 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-green-600" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-gray-900 dark:text-white">Pay {label}</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 font-medium truncate">{jobTitle}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 transition shrink-0"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
            {/* Amount Pill */}
            <div className="bg-gradient-to-r from-[#38BDF8] to-[#0284C7] rounded-2xl p-4 text-white text-center">
              <p className="text-[10px] font-bold uppercase opacity-80 mb-0.5">{label} Amount</p>
              <p className="text-2xl font-black">{fmt(currency, amount)}</p>
              <p className="text-[10px] opacity-70 mt-1">Secured via Paystack · 100% protected</p>
            </div>

            {/* Method Selector */}
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                Choose Payment Method
              </p>
              <div className="space-y-2">
                {METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMethod(m.id)}
                    className={`w-full flex items-center gap-3 p-3.5 rounded-2xl border-2 transition text-left ${
                      selectedMethod === m.id
                        ? 'border-[#38BDF8] bg-sky-50/60 dark:bg-sky-900/20'
                        : 'border-gray-100 dark:border-gray-800 hover:border-gray-200 dark:hover:border-gray-700'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${m.color}`}>
                      {m.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-gray-900 dark:text-white">{m.label}</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">{m.sub}</p>
                    </div>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      selectedMethod === m.id
                        ? 'border-[#38BDF8] bg-[#38BDF8]'
                        : 'border-gray-300 dark:border-gray-600'
                    }`}>
                      {selectedMethod === m.id && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Unsupported currency guard */}
            {!currencyCheck.ok && (
              <div className="bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2.5 text-left">
                <p className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold leading-relaxed">
                  {currencyCheck.error}
                </p>
              </div>
            )}

            {/* Error */}
            {error && (
              <p className="text-[11px] text-red-500 font-medium text-center bg-red-50 dark:bg-red-900/20 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            {/* Test mode notice */}
            {!isPaystackConfigured() && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2 text-center">
                <p className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                  Test Mode — Add <code className="bg-amber-100 dark:bg-amber-900/40 px-1 rounded">VITE_PAYSTACK_PUBLIC_KEY</code> in <code>.env</code> for live payments
                </p>
              </div>
            )}
          </div>

          {/* Footer CTA (pinned) */}
          <div className="shrink-0 px-5 pt-3 pb-5 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 space-y-2">
            <button
              type="button"
              onClick={handlePay}
              disabled={loading || !currencyCheck.ok}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:from-[#0EA5E9] hover:to-[#0369A1] text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-200 dark:shadow-sky-900 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing…
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Pay {fmt(currency, amount)} Securely
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>

            <p className="text-center text-[10px] text-gray-400 dark:text-gray-500">
              Powered by Paystack · Your card details are never stored on our servers
            </p>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
