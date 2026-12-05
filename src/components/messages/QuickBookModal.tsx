import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CalendarCheck, ShieldCheck, ArrowRight, Sparkles } from 'lucide-react';
import { formatMoney } from '../../lib/bookingChat';

interface QuickBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  providerName: string;
  defaultTitle?: string;
  currency: string;
  onSubmitProposal: (jobTitle: string, amount: number) => Promise<void> | void;
}

export default function QuickBookModal({
  isOpen,
  onClose,
  providerName,
  defaultTitle = '',
  currency,
  onSubmitProposal,
}: QuickBookModalProps) {
  const [jobTitle, setJobTitle] = useState(defaultTitle || 'Service Booking');
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setJobTitle(defaultTitle || 'Service Booking');
      setAmount('');
      setSubmitting(false);
    }
  }, [isOpen, defaultTitle]);

  const numAmount = parseFloat(amount) || 0;
  const deposit70 = parseFloat((numAmount * 0.7).toFixed(2));
  const balance30 = parseFloat((numAmount * 0.3).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle.trim() || numAmount <= 0 || submitting) return;
    setSubmitting(true);
    try {
      await onSubmitProposal(jobTitle.trim(), numAmount);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
          />

          {/* Bottom-Sheet Modal sliding up from bottom */}
          <motion.div
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-sky-100 dark:border-gray-800 px-5 pt-3 pb-7"
          >
            {/* Drag handle pill */}
            <div className="w-10 h-1 bg-gray-200 dark:bg-gray-700 rounded-full mx-auto mb-4" />

            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center text-[#0284C7] dark:text-sky-400">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-gray-900 dark:text-white leading-tight">
                    Book {providerName}
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Enter your agreed price to send for confirmation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Job title */}
              <div>
                <label className="text-[10px] font-extrabold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">
                  Service / Job
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Pipe leak repair"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/40 focus:border-[#38BDF8]"
                />
              </div>

              {/* Agreed Amount */}
              <div>
                <label className="text-[10px] font-extrabold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">
                  Agreed Amount ({currency})
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-[#0284C7] dark:text-sky-400">
                    {currency}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="1"
                    autoFocus
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-14 pr-4 py-3.5 rounded-2xl border-2 border-sky-200 dark:border-sky-800 bg-white dark:bg-gray-800 text-lg font-black text-gray-900 dark:text-white focus:outline-none focus:border-[#38BDF8] focus:ring-4 focus:ring-[#38BDF8]/15"
                  />
                </div>
              </div>

              {/* Helpful 70/30 Escrow Preview */}
              {numAmount > 0 ? (
                <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-600 dark:text-gray-300 font-medium">
                      70% Deposit (after provider confirms)
                    </span>
                    <span className="font-black text-[#0284C7] dark:text-sky-400">
                      {formatMoney(currency, deposit70)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500 dark:text-gray-400">30% Balance (on job completion)</span>
                    <span className="font-bold text-gray-700 dark:text-gray-300">
                      {formatMoney(currency, balance30)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-2xl bg-gray-50 dark:bg-gray-800/70 px-3 py-2.5 text-[11px] text-gray-500 dark:text-gray-400">
                  <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <span>
                    Once confirmed by {providerName}, you'll receive an alert to pay the 70% Escrow deposit.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !jobTitle.trim() || numAmount <= 0}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:from-[#0EA5E9] hover:to-[#0369A1] text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-200/70 dark:shadow-none transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Send to {providerName} to Confirm</span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
