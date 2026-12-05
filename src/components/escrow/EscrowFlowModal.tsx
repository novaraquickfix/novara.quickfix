import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Shield, CheckCircle2, Clock, Upload, Image, ArrowRight,
  Lock, AlertTriangle, Banknote, Camera,
  ThumbsUp, Sparkles, Star,
} from 'lucide-react';
import type { EscrowStatus, EscrowTransaction } from '../../types/escrow';
export type { EscrowStatus, EscrowTransaction };
import PaystackCheckout from '../payment/PaystackCheckout';
import { isPaystackConfigured } from '../../lib/paystack';
import type { PaymentMethod } from '../../types/payment';
import {
  escrowApi,
  paymentApi,
  socialApi,
  isSupabaseConfigured,
  isValidUuid,
  uploadCompletionProofFile,
} from '../../lib/supabase';
import { useUiStore } from '../../store/uiStore';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  transaction: EscrowTransaction;
  mode: 'seeker' | 'provider';
  onStatusChange: (tx: EscrowTransaction) => void;
  seekerEmail?: string;
  onPaymentRecorded?: (reference: string, method: PaymentMethod, type: '70_deposit' | '30_balance') => void;
  autoPay70?: boolean;
}

const STEPS: { key: EscrowStatus | string; label: string; sub: string }[] = [
  { key: 'pending',              label: 'Agreement',       sub: 'Job terms agreed' },
  { key: 'deposit_paid',         label: '70% Deposit',     sub: 'Funds in escrow' },
  { key: 'work_in_progress',     label: 'Work Started',    sub: 'Provider working' },
  { key: 'completion_uploaded',  label: 'Proof Uploaded',  sub: 'Photos submitted' },
  { key: 'seeker_approved',      label: 'Approved',        sub: 'Seeker confirmed' },
  { key: 'released',             label: 'Paid Out',        sub: '98% to provider' },
];

const STATUS_ORDER: EscrowStatus[] = [
  'pending', 'deposit_paid', 'work_in_progress',
  'completion_uploaded', 'seeker_approved', 'balance_paid', 'released',
];

function getStepIndex(status: EscrowStatus): number {
  const map: Record<EscrowStatus, number> = {
    pending: 0, deposit_paid: 1, work_in_progress: 2,
    completion_uploaded: 3, seeker_approved: 4, balance_paid: 4,
    released: 5, disputed: 2, refunded: 0,
  };
  return map[status] ?? 0;
}

function fmt(currency: string, amount: number): string {
  return `${currency || 'GHS'} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function nextStatus(current: EscrowStatus, actor: 'seeker' | 'provider'): EscrowStatus | null {
  if (actor === 'seeker') {
    if (current === 'pending') return 'deposit_paid';
    if (current === 'completion_uploaded') return 'seeker_approved';
    if (current === 'seeker_approved') return 'balance_paid';
  }
  if (actor === 'provider') {
    if (current === 'deposit_paid') return 'work_in_progress';
    if (current === 'work_in_progress') return 'completion_uploaded';
  }
  return null;
}

export default function EscrowFlowModal({ isOpen, onClose, transaction: tx, mode, onStatusChange, seekerEmail, onPaymentRecorded, autoPay70 }: Props) {
  const notify = useUiStore((s) => s.notify);
  const [localTx, setLocalTx] = useState<EscrowTransaction>(tx);
  const [loading, setLoading] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<string[]>(tx.completion_photo_urls || []);
  const [showReceipt, setShowReceipt] = useState(localTx.status === 'released');
  const [showPaystackFor, setShowPaystackFor] = useState<'70_deposit' | '30_balance' | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalTx(tx);
    setPhotoUrls(tx.completion_photo_urls || []);
    setShowReceipt(tx.status === 'released');
  }, [tx]);

  useEffect(() => {
    if (isOpen && autoPay70 && tx.status === 'pending' && mode === 'seeker') {
      setShowPaystackFor('70_deposit');
    }
  }, [isOpen, autoPay70, tx.id, tx.status, mode]);

  const stepIndex = getStepIndex(localTx.status);

  const advance = async (toStatus: EscrowStatus, extra?: Partial<EscrowTransaction>) => {
    setLoading(true);
    setPaymentError(null);
    if (isSupabaseConfigured() && isValidUuid(localTx.id)) {
      const { error } = await escrowApi.updateStatus(localTx.id, toStatus, extra);
      if (error) {
        setPaymentError(error.message || 'Unable to update escrow stage.');
        setLoading(false);
        return;
      }
    } else {
      await new Promise(r => setTimeout(r, 400));
    }
    const updated: EscrowTransaction = {
      ...localTx,
      status: toStatus,
      ...extra,
    };
    setLocalTx(updated);
    onStatusChange(updated);
    if (toStatus === 'released') setShowReceipt(true);
    setLoading(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingPhotos(true);
    const uploaded = await Promise.all(
      files.map((f) => uploadCompletionProofFile(localTx.id, f))
    );
    setPhotoUrls((prev) => [...prev, ...uploaded]);
    setUploadingPhotos(false);
  };

  const handleMarkComplete = async () => {
    if (photoUrls.length === 0) {
      alert('Please upload at least one completion photo first.');
      return;
    }
    await advance('completion_uploaded', {
      completion_photo_urls: photoUrls,
      completion_uploaded_at: new Date().toISOString(),
    });
  };

  const handlePay70 = () => setShowPaystackFor('70_deposit');
  const handleStartWork = () => advance('work_in_progress', { work_started_at: new Date().toISOString() });
  const handleApproveAndPay = async () => {
    setShowPaystackFor('30_balance');
  };

  const handlePaystackSuccess = async (reference: string, method: PaymentMethod) => {
    const paymentType = showPaystackFor;
    setShowPaystackFor(null);
    if (!paymentType) return;
    setPaymentError(null);

    // Live Mode: strictly verify payment & execute payouts on the Supabase Edge Function
    if (isSupabaseConfigured() && isValidUuid(localTx.id) && isPaystackConfigured()) {
      setVerifyingPayment(true);
      try {
        const { data, error } = await escrowApi.verifyPaystackPayment({
          escrowId: localTx.id,
          reference,
          paymentType,
          method,
        });

        if (error || !data?.ok || !data.escrow) {
          const errMsg =
            error?.message ||
            data?.error ||
            'Could not verify Paystack payment with server. Please contact support with your reference.';
          setPaymentError(errMsg);
          notify('Payment Verification Failed', errMsg, 'warning');
          return;
        }

        const updatedEscrow = data.escrow as EscrowTransaction;
        setLocalTx(updatedEscrow);
        onStatusChange(updatedEscrow);
        onPaymentRecorded?.(reference, method, paymentType);
        if (updatedEscrow.status === 'released') setShowReceipt(true);

        if (paymentType === '70_deposit') {
          notify('70% Deposit Verified 🛡️', `${fmt(localTx.currency, localTx.deposit_70_amount)} confirmed by Paystack`);
        } else {
          const transferMsg =
            data.transferResult?.message ||
            `${fmt(localTx.currency, localTx.provider_payout_amount)} payout initiated for fixer`;
          notify('Balance Verified & Approved', transferMsg);
        }
      } finally {
        setVerifyingPayment(false);
      }
      return;
    }

    // Offline / Test preview fallback when VITE_PAYSTACK_PUBLIC_KEY or Supabase UUID is not active
    if (paymentType === '70_deposit') {
      await advance('deposit_paid', { deposit_paid_at: new Date().toISOString(), deposit_reference: reference });
      onPaymentRecorded?.(reference, method, '70_deposit');
      notify('70% Deposit Paid (Test Mode)', `${fmt(localTx.currency, localTx.deposit_70_amount)} held safely`);
    } else if (paymentType === '30_balance') {
      await advance('seeker_approved', { seeker_approved_at: new Date().toISOString(), balance_reference: reference });
      onPaymentRecorded?.(reference, method, '30_balance');
      notify('Payment Released (Test Mode)', `${fmt(localTx.currency, localTx.provider_payout_amount)} sent to fixer`);
      setTimeout(() => advance('released', { payout_released_at: new Date().toISOString(), payout_transfer_status: 'success' }), 1200);
    }
  };

  if (!isOpen) return null;

  return (
    <>
    <PaystackCheckout
      isOpen={!!showPaystackFor}
      onClose={() => setShowPaystackFor(null)}
      amount={showPaystackFor === '70_deposit' ? localTx.deposit_70_amount : localTx.balance_30_amount}
      currency={localTx.currency}
      email={seekerEmail || 'user@quickfix.app'}
      jobTitle={localTx.job_title || 'Service Job'}
      escrowId={localTx.id}
      paymentType={showPaystackFor || '70_deposit'}
      onSuccess={handlePaystackSuccess}
    />
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Panel */}
        <motion.div
          initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 300 }}
          className="relative w-full sm:max-w-lg bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] overflow-y-auto"
        >
          {/* Header */}
          <div className="sticky top-0 z-10 bg-white dark:bg-gray-900 px-5 pt-5 pb-3 border-b border-sky-50 dark:border-gray-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-[#0284C7]" />
                </div>
                <div>
                  <h2 className="font-extrabold text-sm text-gray-900 dark:text-white leading-tight">QuickFix Escrow</h2>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">{localTx.job_title || 'Job Payment'}</p>
                </div>
              </div>
              <button onClick={onClose} className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 transition">
                <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
              </button>
            </div>
          </div>

          <div className="px-5 py-4 space-y-5">
            {verifyingPayment && (
              <div className="rounded-2xl bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 p-3.5 flex items-center gap-3">
                <span className="w-4 h-4 border-2 border-[#0284C7] border-t-transparent rounded-full animate-spin shrink-0" />
                <p className="text-xs font-bold text-[#0284C7] dark:text-sky-300">
                  Verifying payment directly with Paystack servers…
                </p>
              </div>
            )}

            {paymentError && (
              <div className="rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3.5 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-red-700 dark:text-red-300 leading-relaxed">
                  {paymentError}
                </p>
              </div>
            )}

            {/* Amount summary */}
            <div className="bg-gradient-to-br from-sky-500 to-blue-600 rounded-2xl p-4 text-white">
              <p className="text-xs font-semibold opacity-80 mb-0.5">Total Agreed Amount</p>
              <p className="text-2xl font-black">{fmt(localTx.currency, localTx.total_amount)}</p>
              <div className="flex gap-3 mt-3">
                <div className="flex-1 bg-white/15 rounded-xl p-2.5">
                  <p className="text-[9px] font-bold uppercase opacity-70">70% Now</p>
                  <p className="text-sm font-extrabold">{fmt(localTx.currency, localTx.deposit_70_amount)}</p>
                </div>
                <div className="flex-1 bg-white/15 rounded-xl p-2.5">
                  <p className="text-[9px] font-bold uppercase opacity-70">30% On Approval</p>
                  <p className="text-sm font-extrabold">{fmt(localTx.currency, localTx.balance_30_amount)}</p>
                </div>
                <div className="flex-1 bg-white/15 rounded-xl p-2.5">
                  <p className="text-[9px] font-bold uppercase opacity-70">Provider Gets</p>
                  <p className="text-sm font-extrabold">{fmt(localTx.currency, localTx.provider_payout_amount)}</p>
                </div>
              </div>
            </div>

            {/* Progress steps */}
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">Progress</p>
              <div className="relative">
                {/* Track line */}
                <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-gray-100 dark:bg-gray-800" />
                <div
                  className="absolute left-4 top-4 w-0.5 bg-[#38BDF8] transition-all duration-700"
                  style={{ height: `${Math.min(stepIndex / (STEPS.length - 1), 1) * 100}%` }}
                />
                <div className="space-y-3">
                  {STEPS.map((step, i) => {
                    const done = i < stepIndex;
                    const active = i === stepIndex;
                    return (
                      <div key={step.key} className="flex items-center gap-3 pl-0.5">
                        <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                          done ? 'bg-[#38BDF8] shadow-md shadow-sky-200 dark:shadow-sky-900' :
                          active ? 'bg-white dark:bg-gray-900 border-2 border-[#38BDF8]' :
                          'bg-gray-100 dark:bg-gray-800'
                        }`}>
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 text-white" />
                          ) : active ? (
                            <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-gray-300 dark:bg-gray-600" />
                          )}
                        </div>
                        <div className={`flex-1 transition-all ${!done && !active ? 'opacity-40' : ''}`}>
                          <p className={`text-xs font-bold leading-tight ${active ? 'text-[#0284C7]' : 'text-gray-800 dark:text-gray-200'}`}>
                            {step.label}
                          </p>
                          <p className="text-[10px] text-gray-500 dark:text-gray-400">{step.sub}</p>
                        </div>
                        {done && <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ── ACTION CARDS per status ── */}

            {/* STEP 1: Seeker pays 70% */}
            {localTx.status === 'pending' && mode === 'seeker' && (
              <div className="bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#0284C7]" />
                  <p className="text-xs font-bold text-gray-900 dark:text-white">Pay 70% Deposit to Escrow</p>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Your deposit is held safely in escrow. The provider is only paid after you approve the completed work.
                </p>
                <button
                  onClick={handlePay70}
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-sky-200 transition disabled:opacity-60"
                >
                  {loading ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Banknote className="w-4 h-4" />}
                  Pay {fmt(localTx.currency, localTx.deposit_70_amount)} to Escrow — via Paystack
                </button>
              </div>
            )}

            {/* STEP 2: Provider sees deposit funded */}
            {localTx.status === 'deposit_paid' && mode === 'provider' && (
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-green-600" />
                  <p className="text-xs font-bold text-green-800 dark:text-green-300">Escrow Funded — Ready to Start!</p>
                </div>
                <p className="text-[11px] text-gray-600 dark:text-gray-400">
                  <strong>{fmt(localTx.currency, localTx.deposit_70_amount)}</strong> is safely locked in escrow. Start work and upload completion photos when done.
                </p>
                <button
                  onClick={handleStartWork}
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-green-200 transition disabled:opacity-60"
                >
                  {loading ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  Acknowledge & Start Work
                </button>
              </div>
            )}

            {localTx.status === 'deposit_paid' && mode === 'seeker' && (
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-1.5">
                  <Shield className="w-4 h-4 text-blue-600" />
                  <p className="text-xs font-bold text-blue-800 dark:text-blue-300">Deposit Secured</p>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {fmt(localTx.currency, localTx.deposit_70_amount)} is locked in escrow. The provider has been notified and will start work shortly.
                </p>
              </div>
            )}

            {/* STEP 3: Provider working → upload completion */}
            {localTx.status === 'work_in_progress' && mode === 'provider' && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-amber-600" />
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Upload Completion Proof</p>
                </div>
                <p className="text-[11px] text-gray-600 dark:text-gray-400">
                  Take clear photos of the completed work. The seeker will review them before releasing payment.
                </p>

                {/* Photo previews */}
                {photoUrls.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {photoUrls.map((url, i) => (
                      <div key={i} className="aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 relative">
                        <img src={url} alt={`Completion ${i + 1}`} className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}

                <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} />

                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhotos}
                  className="w-full py-2.5 rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 text-xs font-bold flex items-center justify-center gap-2 hover:bg-amber-50 dark:hover:bg-amber-900/30 transition disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" /> {uploadingPhotos ? 'Uploading photos…' : `Add Photos (${photoUrls.length} selected)`}
                </button>

                <button
                  onClick={handleMarkComplete}
                  disabled={loading || photoUrls.length === 0}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md transition disabled:opacity-50"
                >
                  {loading ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  Mark Job Complete & Submit
                </button>
              </div>
            )}

            {localTx.status === 'work_in_progress' && mode === 'seeker' && (
              <div className="bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="w-4 h-4 text-[#0284C7]" />
                  <p className="text-xs font-bold text-[#0284C7]">Work In Progress</p>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {localTx.provider_name || 'The provider'} is currently working on the job. You'll be notified when they upload completion photos.
                </p>
              </div>
            )}

            {/* STEP 4: Seeker reviews photos */}
            {localTx.status === 'completion_uploaded' && mode === 'seeker' && (
              <div className="space-y-3">
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Image className="w-4 h-4 text-green-600" />
                    <p className="text-xs font-bold text-green-800 dark:text-green-300">Review Completion Proof</p>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-gray-400">
                    {localTx.provider_name || 'The provider'} has submitted proof photos. Review them and approve to release payment.
                  </p>

                  {/* Show submitted photos */}
                  {photoUrls.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                      {photoUrls.map((url, i) => (
                        <div key={i} className="aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800">
                          <img src={url} alt={`Proof ${i + 1}`} className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                  )}
                  {photoUrls.length === 0 && (
                    <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                      <Image className="w-4 h-4 text-gray-400" />
                      <p className="text-[11px] text-gray-400">Completion photos attached (view in chat)</p>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleApproveAndPay}
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-green-200 dark:shadow-green-900 transition disabled:opacity-60"
                >
                  {loading ? (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <ThumbsUp className="w-4 h-4" />
                  )}
                  Approve & Pay {fmt(localTx.currency, localTx.balance_30_amount)} Balance
                </button>
              </div>
            )}

            {localTx.status === 'completion_uploaded' && mode === 'provider' && (
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <p className="text-xs font-bold text-blue-800 dark:text-blue-300">Awaiting Seeker Approval</p>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Your completion proof has been submitted. Waiting for the client to review and approve payment release.
                </p>
              </div>
            )}

            {/* STEP 5 & 6: Payment releasing / Released receipt */}
            {(localTx.status === 'seeker_approved' || localTx.status === 'balance_paid') && (
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border border-green-200 dark:border-green-800 rounded-2xl p-4 flex items-start gap-3">
                {localTx.payout_transfer_status === 'awaiting_bank_details' || localTx.payout_transfer_status === 'failed' ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                        {localTx.payout_transfer_status === 'awaiting_bank_details'
                          ? 'Balance Paid — Awaiting Provider Payout Account'
                          : 'Balance Paid — Payout Transfer Pending Admin Retry'}
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        {mode === 'provider'
                          ? 'Add your Bank / Mobile Money details in Settings → Payments & Payouts so your 98% payout can be transferred.'
                          : 'Your final 30% payment is verified. QuickFix is completing the provider transfer.'}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin flex-shrink-0 mt-0.5" />
                    <p className="text-xs font-bold text-green-800 dark:text-green-300">
                      Releasing 98% payout to provider via Paystack…
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Receipt */}
            {localTx.status === 'released' && (
              <div className="bg-gradient-to-br from-green-50 to-sky-50 dark:from-green-900/20 dark:to-sky-900/20 border border-green-200 dark:border-green-800 rounded-2xl p-5 space-y-4">
                <div className="text-center">
                  <div className="w-14 h-14 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center mx-auto mb-2">
                    <Sparkles className="w-7 h-7 text-green-500" />
                  </div>
                  <h3 className="font-black text-base text-gray-900 dark:text-white">Payment Complete! 🎉</h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                    {mode === 'seeker' ? 'Your job is done and payment has been released.' : 'Payment has been deposited to your account.'}
                  </p>
                </div>

                {/* Receipt breakdown */}
                <div className="bg-white dark:bg-gray-800 rounded-xl divide-y divide-gray-100 dark:divide-gray-700 text-xs">
                  <div className="flex justify-between p-3">
                    <span className="text-gray-500 dark:text-gray-400">Total Job Amount</span>
                    <span className="font-bold text-gray-900 dark:text-white">{fmt(localTx.currency, localTx.total_amount)}</span>
                  </div>
                  <div className="flex justify-between p-3">
                    <span className="text-gray-500 dark:text-gray-400">70% Deposit Paid</span>
                    <span className="font-bold text-green-600">{fmt(localTx.currency, localTx.deposit_70_amount)}</span>
                  </div>
                  <div className="flex justify-between p-3">
                    <span className="text-gray-500 dark:text-gray-400">30% Balance Paid</span>
                    <span className="font-bold text-green-600">{fmt(localTx.currency, localTx.balance_30_amount)}</span>
                  </div>
                  <div className="flex justify-between p-3">
                    <span className="text-gray-500 dark:text-gray-400">Platform Fee (2%)</span>
                    <span className="font-bold text-orange-500">-{fmt(localTx.currency, localTx.platform_fee_amount)}</span>
                  </div>
                  <div className="flex justify-between p-3 bg-green-50 dark:bg-green-900/20 rounded-b-xl">
                    <span className="font-extrabold text-green-700 dark:text-green-400">Provider Receives</span>
                    <span className="font-black text-green-700 dark:text-green-400">{fmt(localTx.currency, localTx.provider_payout_amount)}</span>
                  </div>
                </div>

                {/* Post-Job Star Review (Seeker) */}
                {mode === 'seeker' && (
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-3.5 border border-sky-100 dark:border-gray-700 space-y-2.5">
                    {reviewSubmitted ? (
                      <p className="text-xs font-bold text-green-600 dark:text-green-400 text-center">
                        ★ Thank you! Your review has been posted to {localTx.provider_name || 'the provider'}'s profile.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs font-bold text-gray-800 dark:text-gray-200 text-center">
                          Rate {localTx.provider_name || 'your fixer'}
                        </p>
                        <div className="flex items-center justify-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRating(star)}
                              className="p-1 transition hover:scale-110"
                            >
                              <Star
                                className={`w-6 h-6 ${
                                  star <= reviewRating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-gray-300 dark:text-gray-600'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share how the work went (optional)..."
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30"
                        />
                        <button
                          type="button"
                          disabled={submittingReview}
                          onClick={async () => {
                            setSubmittingReview(true);
                            await socialApi.submitReview({
                              escrow_id: localTx.id,
                              seeker_id: localTx.seeker_id,
                              provider_id: localTx.provider_id,
                              rating: reviewRating,
                              comment: reviewComment.trim() || undefined,
                            });
                            setSubmittingReview(false);
                            setReviewSubmitted(true);
                          }}
                          className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-white text-xs font-black transition disabled:opacity-60"
                        >
                          {submittingReview ? 'Submitting…' : 'Submit Review'}
                        </button>
                      </>
                    )}
                  </div>
                )}

                <button
                  onClick={onClose}
                  className="w-full py-3 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold transition"
                >
                  Close Receipt
                </button>
              </div>
            )}

            {/* Dispute button */}
            {!['released', 'disputed', 'refunded', 'pending'].includes(localTx.status) && (
              <button
                onClick={() => advance('disputed', { })}
                className="w-full py-2.5 text-[11px] font-bold text-red-500 hover:text-red-600 flex items-center justify-center gap-1.5 transition"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Raise a Dispute
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
    </>
  );
}
