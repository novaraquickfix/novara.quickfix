import { useEffect, useRef, useState } from 'react';
import {
  CreditCard, Phone, ShieldCheck, CheckCircle2, AlertCircle,
  UploadCloud, Loader2, Lock,
} from 'lucide-react';
import {
  formatGhanaCard,
  validateGhanaCard,
  validatePhoneNumber,
  uploadGhanaCardImage,
  resolveGhanaCardImageUrl,
} from '../../lib/verification';

interface GhanaCardVerificationFormProps {
  userId: string;
  ghanaCard: string;
  onGhanaCardChange: (val: string) => void;
  phone: string;
  onPhoneChange: (val: string) => void;
  cardImageUrl?: string | null;
  onCardImageChange?: (url: string) => void;
  error?: string | null;
  compact?: boolean;
}

export function GhanaCardVerificationForm({
  userId,
  ghanaCard,
  onGhanaCardChange,
  phone,
  onPhoneChange,
  cardImageUrl,
  onCardImageChange,
  error,
  compact = false,
}: GhanaCardVerificationFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const cardCheck = validateGhanaCard(ghanaCard);
  const phoneCheck = validatePhoneNumber(phone);

  useEffect(() => {
    let active = true;
    if (!cardImageUrl) {
      setPreviewUrl(null);
      return;
    }
    resolveGhanaCardImageUrl(cardImageUrl).then((resolved) => {
      if (active) setPreviewUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [cardImageUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onCardImageChange) return;
    e.target.value = '';
    setUploadError(null);
    setUploading(true);
    try {
      const ref = await uploadGhanaCardImage(userId || 'provider', file);
      onCardImageChange(ref);
      const signed = await resolveGhanaCardImageUrl(ref);
      setPreviewUrl(signed);
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to upload Ghana Card photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Info Banner */}
      <div className="p-3.5 rounded-2xl bg-sky-50/90 dark:bg-sky-900/20 border border-sky-200 dark:border-sky-800 flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-[#38BDF8] text-white flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-4 h-4" />
        </div>
        <div>
          <h4 className="font-extrabold text-gray-900 dark:text-white text-xs">
            Ghana Card &amp; SIM Number Verification (Admin Reviewed)
          </h4>
          <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5 leading-relaxed">
            Submit the <strong>Ghana Card ID</strong> (<code className="font-mono text-[#0284C7] dark:text-sky-400">GHA-XXXXXXXXX-X</code>) registered to your active <strong>SIM / Phone Number</strong>, along with a clear <strong>Ghana Card photo</strong>. QuickFix Admin reviews submissions before activating your <strong>Verified ID</strong> badge.
          </p>
        </div>
      </div>

      {/* Ghana Card Number */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="input-label dark:text-gray-300 mb-0">
            Ghana Card ID Number (Registered to SIM) <span className="text-red-500">*</span>
          </label>
          {cardCheck.valid && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400">
              <CheckCircle2 className="w-3 h-3" /> Valid Format
            </span>
          )}
        </div>
        <div className="relative">
          <CreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={ghanaCard}
            onChange={(e) => onGhanaCardChange(formatGhanaCard(e.target.value))}
            placeholder="GHA-123456789-0"
            maxLength={15}
            className={`input-field pl-10 pr-10 font-mono uppercase tracking-wide dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs ${
              cardCheck.valid
                ? 'border-green-400 focus:border-green-500 focus:ring-green-200'
                : ghanaCard.length > 4 && !cardCheck.valid
                  ? 'border-amber-300'
                  : ''
            }`}
          />
          {cardCheck.valid && (
            <CheckCircle2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" />
          )}
        </div>
        <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
          Must be the Ghana Card linked to your SIM number below (e.g. <span className="font-mono">GHA-721849302-4</span>)
        </p>
      </div>

      {/* SIM / Phone Number */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="input-label dark:text-gray-300 mb-0">
            SIM / Phone Number <span className="text-red-500">*</span>
          </label>
          {phoneCheck.valid && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400">
              <CheckCircle2 className="w-3 h-3" /> Valid SIM Number
            </span>
          )}
        </div>
        <div className="relative">
          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="tel"
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="+233 24 123 4567"
            className={`input-field pl-10 pr-10 dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs ${
              phoneCheck.valid ? 'border-green-400 focus:border-green-500 focus:ring-green-200' : ''
            }`}
          />
          {phoneCheck.valid && (
            <CheckCircle2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" />
          )}
        </div>
        <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
          Your active SIM number registered with the Ghana Card above
        </p>
      </div>

      {/* Ghana Card Photo Upload */}
      {onCardImageChange && (
        <div>
          <label className="input-label dark:text-gray-300">
            Ghana Card Front Photo <span className="text-red-500">*</span>{' '}
            <span className="text-[10px] font-normal text-gray-400">(For Admin review)</span>
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          {cardImageUrl ? (
            <div className="flex items-center gap-3 p-2.5 rounded-2xl border border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/15">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Ghana Card preview"
                  className="w-16 h-11 rounded-xl object-cover border border-white dark:border-gray-700 shrink-0"
                />
              ) : (
                <div className="w-16 h-11 rounded-xl bg-sky-100 dark:bg-gray-800 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-green-700 dark:text-green-400">
                  Ghana Card photo attached (Private)
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#0284C7] dark:text-sky-400 hover:underline"
                >
                  Replace photo
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className={`w-full border-2 border-dashed border-sky-200 dark:border-gray-700 rounded-2xl ${
                compact ? 'py-3 px-4' : 'p-5'
              } text-center bg-sky-50/30 dark:bg-gray-800/40 hover:bg-sky-50 dark:hover:bg-gray-800 transition flex items-center justify-center gap-2.5`}
            >
              {uploading ? (
                <Loader2 className="w-5 h-5 text-[#38BDF8] animate-spin" />
              ) : (
                <UploadCloud className="w-5 h-5 text-[#38BDF8]" />
              )}
              <div className="text-left">
                <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
                  {uploading ? 'Uploading Ghana Card photo…' : 'Upload Photo of Ghana Card'}
                </p>
                <p className="text-[10px] text-gray-400">PNG or JPG · stored private</p>
              </div>
            </button>
          )}
        </div>
      )}

      {/* Privacy assurance */}
      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 dark:text-gray-500">
        <Lock className="w-3 h-3 shrink-0" />
        <span>Your Ghana Card number is masked publicly and used only to verify it matches your registered SIM number and ID photo.</span>
      </div>

      {/* Validation / Upload Error */}
      {(uploadError || error) && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{uploadError || error}</span>
        </div>
      )}
    </div>
  );
}
