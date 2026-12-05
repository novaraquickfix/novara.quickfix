import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ShieldCheck, Banknote, X, ArrowRight } from 'lucide-react';
import { formatMoney, type BookingConfirmedPayload } from '../../lib/bookingChat';

interface DepositAlertModalProps {
  proposal: BookingConfirmedPayload | null;
  onClose: () => void;
  onPayDeposit: (proposal: BookingConfirmedPayload) => void;
}

export default function DepositAlertModal({
  proposal,
  onClose,
  onPayDeposit,
}: DepositAlertModalProps) {
  return (
    <AnimatePresence>
      {proposal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          />

          {/* Alert Card */}
          <motion.div
            initial={{ y: 60, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 60, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-100 dark:border-gray-800 p-6"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mb-5">
              <div className="w-14 h-14 rounded-3xl bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 flex items-center justify-center mx-auto mb-3 text-green-600 dark:text-green-400">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 mb-2">
                Booking Confirmed
              </span>
              <h3 className="text-lg font-black text-gray-900 dark:text-white leading-snug">
                Pay 70% Deposit to Start
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                <strong>{proposal.providerName}</strong> confirmed{' '}
                <span className="text-gray-800 dark:text-gray-200 font-semibold">{proposal.jobTitle}</span>.
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-cyan-50 dark:from-sky-900/25 dark:to-cyan-900/20 border border-sky-100 dark:border-sky-800 p-4 space-y-2.5 mb-5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500 dark:text-gray-400">Agreed Total</span>
                <span className="font-bold text-gray-900 dark:text-white">
                  {formatMoney(proposal.currency, proposal.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm pt-2 border-t border-sky-100 dark:border-sky-800/70">
                <span className="font-extrabold text-[#0284C7] dark:text-sky-400">70% Deposit Due Now</span>
                <span className="font-black text-base text-[#0284C7] dark:text-sky-300">
                  {formatMoney(proposal.currency, proposal.deposit70)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-gray-500 dark:text-gray-400">30% Paid After Completion</span>
                <span className="font-semibold text-gray-700 dark:text-gray-300">
                  {formatMoney(proposal.currency, proposal.balance30)}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 mb-5 px-1">
              <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
              <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                Your 70% deposit stays safely in QuickFix Escrow. Once you pay,{' '}
                <strong>{proposal.providerName}</strong> will be notified immediately to start work.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onPayDeposit(proposal)}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:from-[#0EA5E9] hover:to-[#0369A1] text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-200 dark:shadow-none transition active:scale-[0.99]"
              >
                <Banknote className="w-4 h-4" />
                <span>Pay {formatMoney(proposal.currency, proposal.deposit70)} Deposit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-2xl text-xs font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
              >
                Pay from chat later
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
