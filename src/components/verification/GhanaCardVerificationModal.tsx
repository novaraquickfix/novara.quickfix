import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { GhanaCardVerificationForm } from './GhanaCardVerificationForm';
import {
  validateGhanaCard,
  validatePhoneNumber,
  detectGhanaMomoChannel,
  splitFullNameForKyc,
  type GhanaMomoChannel,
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

  const initialNames = splitFullNameForKyc(profile?.full_name);

  const [ghanaCard, setGhanaCard] = useState(profile?.ghana_card_number || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [momoChannel, setMomoChannel] = useState<GhanaMomoChannel>(
    detectGhanaMomoChannel(profile?.phone || '')
  );
  const [firstnames, setFirstnames] = useState(initialNames.firstnames);
  const [surname, setSurname] = useState(initialNames.surname);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [cardImageUrl, setCardImageUrl] = useState(profile?.ghana_card_image_url || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && profile) {
      const split = splitFullNameForKyc(profile.full_name);
      setGhanaCard(profile.ghana_card_number || '');
      setPhone(profile.phone || '');
      setMomoChannel(detectGhanaMomoChannel(profile.phone || ''));
      setFirstnames((prev) => prev || split.firstnames);
      setSurname((prev) => prev || split.surname);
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
      setError(phoneRes.error || 'Invalid phone number');
      return;
    }

    if (!firstnames.trim() || !surname.trim()) {
      setError('Enter the First Name(s) and Surname printed on your Ghana Card.');
      return;
    }

    if (!dateOfBirth.trim()) {
      setError('Select the Date of Birth printed on your Ghana Card.');
      return;
    }

    if (!cardImageUrl) {
      setError('Please upload a clear photo of the front of your Ghana Card.');
      return;
    }

    setSaving(true);
    try {
      const result = await api.verifyGhanaKycWithHubtel({
        userId: profile.id,
        ghanaCardNumber: cardRes.normalized,
        phone: phoneRes.normalized,
        momoChannel,
        surname: surname.trim(),
        firstnames: firstnames.trim(),
        gender,
        dateOfBirth: dateOfBirth.trim(),
        cardImageUrl: cardImageUrl || null,
        businessName: profile.full_name || 'Service Provider',
      });

      if (result.mode === 'duplicate_card') {
        setError(result.message);
        return;
      }

      if (result.mode === 'momo_name_mismatch' || result.mode === 'ghana_card_mismatch') {
        setError(result.message);
        setProfile({
          ...profile,
          phone: phoneRes.normalized,
          phone_verified: true,
          ghana_card_number: cardRes.normalized,
          ghana_card_image_url: cardImageUrl || null,
          id_verified: false,
          verification_status: 'pending',
        });
        return;
      }

      const verifiedNow = !!result.verified;
      const keepExistingSame =
        !verifiedNow &&
        !result.configured &&
        profile.verification_status === 'verified' &&
        profile.id_verified === true &&
        profile.ghana_card_number === cardRes.normalized &&
        profile.ghana_card_image_url === cardImageUrl;

      const finalVerified = verifiedNow || keepExistingSame;

      setProfile({
        ...profile,
        phone: phoneRes.normalized,
        phone_verified: true,
        ghana_card_number: cardRes.normalized,
        ghana_card_image_url: cardImageUrl || null,
        id_verified: finalVerified,
        verification_status: finalVerified ? 'verified' : 'pending',
      });

      notify(
        finalVerified ? 'Verified via Hubtel NIA + MoMo! 🛡️' : 'Submitted for Admin Review ⏳',
        result.message,
        finalVerified ? 'success' : 'info'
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
            className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-100 dark:border-gray-800 overflow-hidden"
          >
            {/* Pinned Header */}
            <div className="shrink-0 px-5 pt-4 pb-3 border-b border-sky-50 dark:border-gray-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center text-[#0284C7] dark:text-sky-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-gray-900 dark:text-white leading-tight">
                    Verify Ghana Card &amp; MoMo Number
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Matches your MoMo registration name with NIA Ghana Card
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
                momoChannel={momoChannel}
                onMomoChannelChange={setMomoChannel}
                firstnames={firstnames}
                onFirstnamesChange={(v) => { setFirstnames(v); setError(null); }}
                surname={surname}
                onSurnameChange={(v) => { setSurname(v); setError(null); }}
                gender={gender}
                onGenderChange={setGender}
                dateOfBirth={dateOfBirth}
                onDateOfBirthChange={(v) => { setDateOfBirth(v); setError(null); }}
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
                <span>{saving ? 'Checking Ghana Card & MoMo…' : 'Verify Ghana Card & MoMo'}</span>
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
