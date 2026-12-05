import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Shield, Banknote, Info, ChevronRight } from 'lucide-react';
import type { EscrowTransaction } from '../../types/escrow';
import { useAuthStore } from '../../store/authStore';
import { escrowApi, isSupabaseConfigured, isValidUuid } from '../../lib/supabase';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  providerName?: string;
  providerId?: string;
  defaultTitle?: string;
  defaultAmount?: number;
  currency?: string;
  onEscrowCreated: (tx: EscrowTransaction) => void;
}

export default function InitiateEscrowModal({
  isOpen,
  onClose,
  providerName = 'Service Provider',
  providerId = '',
  defaultTitle = '',
  defaultAmount,
  currency: propCurrency,
  onEscrowCreated,
}: Props) {
  const { profile } = useAuthStore();
  const currency = propCurrency || profile?.currency || 'GHS';

  const [jobTitle, setJobTitle] = useState(defaultTitle);
  const [amount, setAmount] = useState(defaultAmount?.toString() || '');
  const [loading, setLoading] = useState(false);

  const numAmount = parseFloat(amount) || 0;
  const deposit = numAmount * 0.70;
  const balance = numAmount * 0.30;
  const fee = numAmount * 0.02;
  const payout = numAmount * 0.98;

  const fmt = (n: number) =>
    `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleCreate = async () => {
    if (!jobTitle.trim() || numAmount <= 0) return;
    setLoading(true);

    let createdTx: EscrowTransaction | null = null;

    if (isSupabaseConfigured() && isValidUuid(profile?.id) && isValidUuid(providerId)) {
      const { data, error } = await escrowApi.create({
        seeker_id: profile!.id,
        provider_id: providerId,
        total_amount: numAmount,
        currency,
        status: 'pending',
        job_title: jobTitle.trim(),
        provider_name: providerName,
        seeker_name: profile?.full_name || 'Seeker',
      });
      if (!error && data) {
        createdTx = data as EscrowTransaction;
      }
    }

    const newTx: EscrowTransaction = createdTx || {
      id: `esc-${Date.now()}`,
      seeker_id: profile?.id || '',
      provider_id: providerId,
      total_amount: numAmount,
      currency,
      deposit_70_amount: parseFloat(deposit.toFixed(2)),
      balance_30_amount: parseFloat(balance.toFixed(2)),
      platform_fee_amount: parseFloat(fee.toFixed(2)),
      provider_payout_amount: parseFloat(payout.toFixed(2)),
      status: 'pending',
      job_title: jobTitle.trim(),
      provider_name: providerName,
      seeker_name: profile?.full_name || 'You',
      created_at: new Date().toISOString(),
    };

    setLoading(false);
    onEscrowCreated(newTx);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />
        <motion.div
          initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 300 }}
          className="relative w-full sm:max-w-md bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl px-5 pt-5 pb-8"
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center">
                <Shield className="w-5 h-5 text-[#0284C7]" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm text-gray-900 dark:text-white">Safe Job Payment</h2>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">with {providerName}</p>
              </div>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center hover:bg-gray-200 transition">
              <X className="w-4 h-4 text-gray-500" />
            </button>
          </div>

          {/* Info banner */}
          <div className="flex items-start gap-2 bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 rounded-xl px-3 py-2.5 mb-4">
            <Info className="w-3.5 h-3.5 text-[#0284C7] flex-shrink-0 mt-0.5" />
            <p className="text-[10px] text-sky-700 dark:text-sky-400 leading-relaxed">
              You pay <strong>70% upfront</strong> into secure escrow. The provider gets paid only after you approve the completed job.
            </p>
          </div>

          {/* Inputs */}
          <div className="space-y-3 mb-4">
            <div>
              <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 block">Job Description</label>
              <input
                type="text"
                value={jobTitle}
                onChange={e => setJobTitle(e.target.value)}
                placeholder="e.g. Borehole pump repair & filter service"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 block">Agreed Total Amount ({currency})</label>
              <input
                type="number"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0.00"
                min={0}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
            </div>
          </div>

          {/* Fee breakdown */}
          {numAmount > 0 && (
            <div className="bg-gray-50 dark:bg-gray-800 rounded-2xl divide-y divide-gray-100 dark:divide-gray-700 mb-5 text-xs overflow-hidden">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-500 dark:text-gray-400">Total Job Amount</span>
                <span className="font-bold text-gray-900 dark:text-white">{fmt(numAmount)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-500 dark:text-gray-400">Pay Now (70% deposit)</span>
                <span className="font-extrabold text-[#0284C7]">{fmt(deposit)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-500 dark:text-gray-400">Pay On Completion (30%)</span>
                <span className="font-bold text-gray-700 dark:text-gray-300">{fmt(balance)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-500 dark:text-gray-400">Platform Fee (2%)</span>
                <span className="font-bold text-orange-500">-{fmt(fee)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5 bg-green-50 dark:bg-green-900/20">
                <span className="font-bold text-green-700 dark:text-green-400">Provider Receives</span>
                <span className="font-extrabold text-green-700 dark:text-green-400">{fmt(payout)}</span>
              </div>
            </div>
          )}

          <button
            onClick={handleCreate}
            disabled={loading || !jobTitle.trim() || numAmount <= 0}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:from-[#0EA5E9] hover:to-[#0369A1] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-sky-200 dark:shadow-sky-900 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Banknote className="w-4 h-4" />
            )}
            {numAmount > 0 ? `Pay ${currency} ${deposit.toLocaleString(undefined, { minimumFractionDigits: 2 })} to Escrow` : 'Start Escrow'}
            {!loading && <ChevronRight className="w-4 h-4" />}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
