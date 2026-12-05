import { useState, useEffect } from 'react';
import { Shield, ChevronRight, Clock, CheckCircle2, AlertTriangle, Lock } from 'lucide-react';
import EscrowFlowModal from './EscrowFlowModal';
import type { EscrowTransaction, EscrowStatus } from '../../types/escrow';
import type { PaymentMethod } from '../../types/payment';

interface Props {
  transaction: EscrowTransaction;
  mode: 'seeker' | 'provider';
  onStatusChange?: (tx: EscrowTransaction) => void;
  onPaymentRecorded?: (reference: string, method: PaymentMethod, type: '70_deposit' | '30_balance') => void;
  seekerEmail?: string;
  compact?: boolean;
}

const STATUS_META: Record<EscrowStatus, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  pending:              { label: 'Awaiting Deposit',      color: 'text-amber-700',  bg: 'bg-amber-50 border-amber-200',   icon: <Lock className="w-3.5 h-3.5" /> },
  deposit_paid:         { label: 'Deposit Secured',       color: 'text-blue-700',   bg: 'bg-blue-50 border-blue-200',     icon: <Shield className="w-3.5 h-3.5" /> },
  work_in_progress:     { label: 'Work In Progress',      color: 'text-sky-700',    bg: 'bg-sky-50 border-sky-200',       icon: <Clock className="w-3.5 h-3.5" /> },
  completion_uploaded:  { label: 'Proof Submitted',       color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-200', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  seeker_approved:      { label: 'Approved',              color: 'text-green-700',  bg: 'bg-green-50 border-green-200',   icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  balance_paid:         { label: 'Releasing Payment',     color: 'text-green-700',  bg: 'bg-green-50 border-green-200',   icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  released:             { label: 'Paid Out ✓',            color: 'text-green-700',  bg: 'bg-green-50 border-green-200',   icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  disputed:             { label: 'Under Dispute',         color: 'text-red-700',    bg: 'bg-red-50 border-red-200',       icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  refunded:             { label: 'Refunded',              color: 'text-gray-700',   bg: 'bg-gray-50 border-gray-200',     icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
};

function fmt(currency: string, amount: number): string {
  return `${currency || 'GHS'} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

export default function EscrowStatusCard({ transaction: tx, mode, onStatusChange, onPaymentRecorded, seekerEmail, compact }: Props) {
  const [localTx, setLocalTx] = useState(tx);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setLocalTx(tx);
  }, [tx]);

  const meta = STATUS_META[localTx.status] || STATUS_META['pending'];

  const handleChange = (updated: EscrowTransaction) => {
    setLocalTx(updated);
    onStatusChange?.(updated);
  };

  return (
    <>
      <button
        onClick={() => setModalOpen(true)}
        className={`w-full text-left rounded-2xl border p-3.5 flex items-center gap-3 hover:shadow-sm transition-all ${meta.bg} dark:bg-opacity-20`}
      >
        {/* Shield icon */}
        <div className={`w-9 h-9 rounded-xl bg-white dark:bg-gray-800 shadow-sm flex items-center justify-center flex-shrink-0 ${meta.color}`}>
          <Shield className="w-4.5 h-4.5" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`text-[10px] font-black uppercase tracking-wider ${meta.color}`}>Escrow</span>
            <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${meta.bg} ${meta.color}`}>
              {meta.icon} {meta.label}
            </span>
          </div>
          {!compact && (
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
                {fmt(localTx.currency, localTx.total_amount)}
              </span>
              <span className="text-[10px] text-gray-400 dark:text-gray-500">
                · 70%: {fmt(localTx.currency, localTx.deposit_70_amount)}
              </span>
            </div>
          )}
          {compact && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400 font-medium mt-0.5 truncate">
              {localTx.job_title || 'Job Payment'} · {fmt(localTx.currency, localTx.total_amount)}
            </p>
          )}
        </div>

        <div className={`flex items-center gap-1 text-[11px] font-bold ${meta.color} flex-shrink-0`}>
          <span className="hidden sm:inline">View</span>
          <ChevronRight className="w-4 h-4" />
        </div>
      </button>

      <EscrowFlowModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        transaction={localTx}
        mode={mode}
        onStatusChange={handleChange}
        seekerEmail={seekerEmail}
        onPaymentRecorded={onPaymentRecorded}
      />
    </>
  );
}
