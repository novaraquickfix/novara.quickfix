import { useEffect, useRef, useState } from 'react';
import {
  CreditCard, Phone, ShieldCheck, CheckCircle2, AlertCircle,
  UploadCloud, Loader2, Lock, User, Calendar,
} from 'lucide-react';
import {
  formatGhanaCard,
  validateGhanaCard,
  validatePhoneNumber,
  uploadGhanaCardImage,
  resolveGhanaCardImageUrl,
  GHANA_MOMO_NETWORKS,
  detectGhanaMomoChannel,
  type GhanaMomoChannel,
} from '../../lib/verification';

interface GhanaCardVerificationFormProps {
  userId: string;
  ghanaCard: string;
  onGhanaCardChange: (val: string) => void;
  phone: string;
  onPhoneChange: (val: string) => void;
  momoChannel?: GhanaMomoChannel;
  onMomoChannelChange?: (val: GhanaMomoChannel) => void;
  surname?: string;
  onSurnameChange?: (val: string) => void;
  firstnames?: string;
  onFirstnamesChange?: (val: string) => void;
  gender?: 'male' | 'female';
  onGenderChange?: (val: 'male' | 'female') => void;
  dateOfBirth?: string;
  onDateOfBirthChange?: (val: string) => void;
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
  momoChannel,
  onMomoChannelChange,
  surname = '',
  onSurnameChange,
  firstnames = '',
  onFirstnamesChange,
  gender = 'male',
  onGenderChange,
  dateOfBirth = '',
  onDateOfBirthChange,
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
  const activeChannel = momoChannel || detectGhanaMomoChannel(phone);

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

  const handlePhoneInput = (val: string) => {
    onPhoneChange(val);
    if (onMomoChannelChange) {
      const detected = detectGhanaMomoChannel(val);
      onMomoChannelChange(detected);
    }
  };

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
            Ghana Card &amp; MoMo Cross-Verification (Hubtel / NIA)
          </h4>
          <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5 leading-relaxed">
            Your <strong>Mobile Money number</strong> must be registered in the same legal name as your <strong>Ghana Card</strong> (<code className="font-mono text-[#0284C7] dark:text-sky-400">GHA-XXXXXXXXX-X</code>). When Hubtel KYC matches both records, your <strong>Verified ID</strong> badge activates automatically (otherwise QuickFix Admin reviews your card photo).
          </p>
        </div>
      </div>

      {/* Ghana Card Number */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="input-label dark:text-gray-300 mb-0">
            Ghana Card ID Number <span className="text-red-500">*</span>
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
          Example: <span className="font-mono">GHA-721849302-4</span> (10 digits on the front of your NIA card)
        </p>
      </div>

      {/* Phone Number + MoMo Network */}
      <div className="space-y-2.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="input-label dark:text-gray-300 mb-0">
              MoMo / Registered Phone Number <span className="text-red-500">*</span>
            </label>
            {phoneCheck.valid && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400">
                <CheckCircle2 className="w-3 h-3" /> Valid Phone
              </span>
            )}
          </div>
          <div className="relative">
            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => handlePhoneInput(e.target.value)}
              placeholder="+233 24 123 4567"
              className={`input-field pl-10 pr-10 dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs ${
                phoneCheck.valid ? 'border-green-400 focus:border-green-500 focus:ring-green-200' : ''
              }`}
            />
            {phoneCheck.valid && (
              <CheckCircle2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" />
            )}
          </div>
        </div>

        {onMomoChannelChange && (
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block mb-1.5">
              Mobile Money Network (for SIM / MoMo Name Match)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {GHANA_MOMO_NETWORKS.map((net) => {
                const selected = activeChannel === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => onMomoChannelChange(net.id)}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition ${
                      selected
                        ? 'border-[#38BDF8] bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 ring-1 ring-[#38BDF8]'
                        : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-sky-200'
                    }`}
                  >
                    {net.short}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Ghana Card Holder Details (Exact NIA Name & DOB for Hubtel Match) */}
      {(onSurnameChange || onFirstnamesChange || onDateOfBirthChange) && (
        <div className="p-3.5 rounded-2xl bg-gray-50/80 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 space-y-3">
          <p className="text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Exact Name &amp; Details Printed on Your Ghana Card
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onFirstnamesChange && (
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  First Name(s) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                  <input
                    type="text"
                    value={firstnames}
                    onChange={(e) => onFirstnamesChange(e.target.value)}
                    placeholder="e.g. Kwame John"
                    className="input-field pl-9 dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                  />
                </div>
              </div>
            )}

            {onSurnameChange && (
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Surname <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={surname}
                  onChange={(e) => onSurnameChange(e.target.value)}
                  placeholder="e.g. Mensah"
                  className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onDateOfBirthChange && (
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Date of Birth <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => onDateOfBirthChange(e.target.value)}
                    className="input-field pl-9 dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                  />
                </div>
              </div>
            )}

            {onGenderChange && (
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Gender on Card
                </label>
                <select
                  value={gender}
                  onChange={(e) => onGenderChange(e.target.value === 'female' ? 'female' : 'male')}
                  className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ghana Card Photo Upload */}
      {onCardImageChange && (
        <div>
          <label className="input-label dark:text-gray-300">
            Ghana Card Front Photo <span className="text-red-500">*</span>{' '}
            <span className="text-[10px] font-normal text-gray-400">(Backup proof for Admin review)</span>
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
        <span>Your Ghana Card number is masked publicly and cross-checked with your MoMo name only for ID verification.</span>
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
