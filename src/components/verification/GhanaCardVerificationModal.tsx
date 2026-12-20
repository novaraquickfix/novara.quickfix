import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { GhanaCardVerificationForm } from './GhanaCardVerificationForm';
import {
  validateGhanaCard,
  validatePhoneNumber,
} from '../../lib/verification';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import { api } from '../../lib/supabase';

interface GhanaCardVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerified?: () => void;
}

export function GhanaCardVerificationModal({
  isOpen,
  onClose,
  onVerified,
}: GhanaCardVerificationModalProps) {
  const { profile, setProfile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);

  const [ghanaCard, setGhanaCard] = useState(profile?.ghana_card_number || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [cardImageUrl, setCardImageUrl] = useState(profile?.ghana_card_image_url || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && profile) {
      setGhanaCard(profile.ghana_card_number || '');
      setPhone(profile.phone || '');
      setCardImageUrl(profile.ghana_card_image_url || '');
      setError(null);
    }
  }, [isOpen, profile]);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);

    const cardRes = validateGhanaCard(ghanaCard);
    if (!cardRes.valid) {
      setError(cardRes.error || 'Invalid Ghana Card number');
      return;
    }

    const phoneRes = validatePhoneNumber(phone);
    if (!phoneRes.valid) {
      setError(phoneRes.error || 'Invalid SIM / phone number');
      return;
    }

    if (!cardImageUrl) {
      setError('Please upload a clear photo of the front of your Ghana Card.');
      return;
    }

    setSaving(true);
    try {
      const { error: dbErr } = await api.verifyProviderIdentity(profile.id, {
        ghana_card_number: cardRes.normalized,
        ghana_card_image_url: cardImageUrl || null,
        phone: phoneRes.normalized,
        business_name: profile.full_name || 'Service Provider',
      });

      if (dbErr) {
        if (dbErr.code === '23505') {
          setError('This Ghana Card number is already linked to another QuickFix provider account.');
        } else {
          setError(dbErr.message || 'Could not save verification details. Please try again.');
        }
        return;
      }

      const isAlreadySameVerified =
        profile.verification_status === 'verified' &&
        profile.id_verified === true &&
        profile.ghana_card_number === cardRes.normalized &&
        profile.ghana_card_image_url === cardImageUrl;

      setProfile({
        ...profile,
        phone: phoneRes.normalized,
        phone_verified: true,
        ghana_card_number: cardRes.normalized,
        ghana_card_image_url: cardImageUrl || null,
        id_verified: isAlreadySameVerified,
        verification_status: isAlreadySameVerified ? 'verified' : 'pending',
      });

      notify(
        isAlreadySameVerified ? 'SIM & ID Confirmed 🛡️' : 'Submitted for Admin Review ⏳',
        isAlreadySameVerified
          ? 'Your verified Ghana Card & SIM number remain active.'
          : `Ghana Card ${cardRes.normalized} & SIM ${phoneRes.normalized} submitted. QuickFix Admin will approve your Verified ID badge after inspecting your card photo.`,
        isAlreadySameVerified ? 'success' : 'info'
      );
      onVerified?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 300 }}
            className="relative w-full sm:max-w-md max-h-[92dvh] flex flex-col bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-100 dark:border-gray-800 overflow-hidden"
          >
            {/* Pinned Header */}
            <div className="shrink-0 px-5 pt-4 pb-3 border-b border-sky-50 dark:border-gray-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center text-[#0284C7] dark:text-sky-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-gray-900 dark:text-white leading-tight">
                    Verify Ghana Card &amp; SIM Number
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Ghana Card must belong to your registered SIM number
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

            <form onSubmit={handleVerifySubmit} className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
              <GhanaCardVerificationForm
                userId={profile?.id || 'provider'}
                ghanaCard={ghanaCard}
                onGhanaCardChange={(v) => { setGhanaCard(v); setError(null); }}
                phone={phone}
                onPhoneChange={(v) => { setPhone(v); setError(null); }}
                cardImageUrl={cardImageUrl}
                onCardImageChange={setCardImageUrl}
                error={error}
                compact
              />

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:from-[#0EA5E9] hover:to-[#0369A1] text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-200/70 dark:shadow-none transition disabled:opacity-50"
              >
                {saving ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{saving ? 'Submitting…' : 'Submit for Admin Review'}</span>
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
