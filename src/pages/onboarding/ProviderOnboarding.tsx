import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wrench, MapPin, DollarSign, ArrowRight, ArrowLeft,
  ShieldCheck, Sparkles, Check, User, Briefcase, Phone,
  AlertCircle, Loader2, Calendar,
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { Button } from '../../components/ui/Button';
import { useAuthStore, useOnboardingStore } from '../../store/authStore';
import { SERVICE_CATEGORIES, COUNTRIES, PRICING_MODELS, DAYS } from '../../lib/constants';
import { api, isSupabaseConfigured, isValidUuid } from '../../lib/supabase';
import { GhanaCardVerificationForm } from '../../components/verification/GhanaCardVerificationForm';
import {
  validateGhanaCard,
  validatePhoneNumber,
  maskGhanaCard,
  detectGhanaMomoChannel,
  splitFullNameForKyc,
  type GhanaMomoChannel,
} from '../../lib/verification';

const PLACEHOLDER_BIZ = new Set([
  'service provider',
  'master fixer services',
  'verified service provider',
]);
const PLACEHOLDER_BIO =
  'experienced trade professional with 8+ years delivering high-quality repairs with warranty.';

export default function ProviderOnboarding() {
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as {
    fromSwitch?: boolean;
    fromIncomplete?: boolean;
    missing?: string[];
  } | null) || null;

  const { profile, setProfile, user } = useAuthStore();
  const { providerData, updateProviderData, userId } = useOnboardingStore();

  const [step, setStep] = useState(1);
  const [hydrating, setHydrating] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 1: Personal Profile fields
  const [fullName, setFullName] = useState(
    profile?.full_name && profile.full_name !== 'QuickFix User'
      ? profile.full_name
      : providerData.fullName || user?.user_metadata?.full_name || ''
  );
  const [phone, setPhone] = useState(profile?.phone || providerData.phone || '');
  const [country, setCountry] = useState(profile?.country || 'Ghana');
  const [city, setCity] = useState(profile?.city || '');

  // Step 2: Business Profile & Trades fields
  const initialBiz =
    providerData.businessName && !PLACEHOLDER_BIZ.has(providerData.businessName.toLowerCase())
      ? providerData.businessName
      : '';
  const initialBio =
    providerData.bio && providerData.bio.toLowerCase() !== PLACEHOLDER_BIO
      ? providerData.bio
      : '';

  const [businessName, setBusinessName] = useState(initialBiz);
  const [experienceYears, setExperienceYears] = useState('2');
  const [bio, setBio] = useState(initialBio);
  const [categories, setCategories] = useState<string[]>(
    providerData.categories.length > 0 ? providerData.categories : []
  );

  // Step 3: Coverage, Pricing & Weekly Availability
  const [serviceArea, setServiceArea] = useState(providerData.serviceArea || '');
  const [pricingModel, setPricingModel] = useState<'hourly' | 'fixed' | 'negotiable'>(
    providerData.pricingModel || 'negotiable'
  );
  const [basePrice, setBasePrice] = useState(providerData.basePrice || '');
  const [currency, setCurrency] = useState(profile?.currency || providerData.currency || 'GHS');
  const [availability, setAvailability] = useState<Record<string, boolean>>(
    providerData.availability || {
      Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: true, Sun: false,
    }
  );

  // Step 4: Ghana Card, MoMo Match & Identity Verification
  const [ghanaCard, setGhanaCard] = useState(
    profile?.ghana_card_number || providerData.ghanaCardNumber || ''
  );
  const [momoChannel, setMomoChannel] = useState<GhanaMomoChannel>(
    detectGhanaMomoChannel(profile?.phone || providerData.phone || '')
  );
  const [kycFirstnames, setKycFirstnames] = useState('');
  const [kycSurname, setKycSurname] = useState('');
  const [kycGender, setKycGender] = useState<'male' | 'female'>('male');
  const [kycDob, setKycDob] = useState('');
  const [ghanaCardImageUrl, setGhanaCardImageUrl] = useState(
    profile?.ghana_card_image_url || providerData.ghanaCardImageUrl || ''
  );
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sync personal profile fields whenever auth/profile hydrates
  useEffect(() => {
    if (profile?.full_name && profile.full_name !== 'QuickFix User') {
      setFullName((prev) => prev || profile.full_name);
    } else if (user?.user_metadata?.full_name) {
      setFullName((prev) => prev || user.user_metadata.full_name);
    }
    if (profile?.phone) setPhone((prev) => prev || profile.phone || '');
    if (profile?.country) setCountry(profile.country);
    if (profile?.city) setCity((prev) => prev || profile.city || '');
  }, [profile?.full_name, profile?.phone, profile?.country, profile?.city, user?.user_metadata?.full_name]);

  useEffect(() => {
    const split = splitFullNameForKyc(fullName);
    if (split.firstnames) setKycFirstnames((prev) => prev || split.firstnames);
    if (split.surname) setKycSurname((prev) => prev || split.surname);
  }, [fullName]);

  useEffect(() => {
    setMomoChannel(detectGhanaMomoChannel(phone));
  }, [phone]);

  // Hydrate existing business provider record from Supabase if switching or resuming
  useEffect(() => {
    const uid = user?.id || profile?.id;
    if (!uid || !isSupabaseConfigured() || !isValidUuid(uid)) return;

    let active = true;
    setHydrating(true);
    api
      .getProviderSetupSnapshot(uid)
      .then(({ providerProfile: prov, categories: existingCats }) => {
        if (!active || !prov) return;

        if (prov.business_name && !PLACEHOLDER_BIZ.has(prov.business_name.toLowerCase())) {
          setBusinessName((prev) => prev || prov.business_name);
        }
        if (prov.bio && prov.bio.toLowerCase() !== PLACEHOLDER_BIO) {
          setBio((prev) => prev || prov.bio || '');
        }
        if (prov.experience_years !== undefined && prov.experience_years !== null) {
          setExperienceYears(String(prov.experience_years));
        }
        if (prov.service_area) {
          setServiceArea((prev) => prev || prov.service_area || '');
        }
        if (prov.pricing_model) {
          setPricingModel(prov.pricing_model);
        }
        if (prov.base_price && Number(prov.base_price) > 0) {
          setBasePrice((prev) => prev || String(prov.base_price));
        }
        if (prov.currency) {
          setCurrency(prov.currency);
        }
        if (prov.ghana_card_number) {
          setGhanaCard((prev) => prev || prov.ghana_card_number || '');
        }
        if (prov.ghana_card_image_url) {
          setGhanaCardImageUrl((prev) => prev || prov.ghana_card_image_url || '');
        }
        if (prov.availability && Object.keys(prov.availability).some((k) => k !== '_verification')) {
          const cleanAvail: Record<string, boolean> = {};
          for (const d of DAYS) {
            cleanAvail[d] = !!prov.availability[d];
          }
          setAvailability(cleanAvail);
        }
        if (existingCats.length > 0) {
          setCategories((prev) => (prev.length > 0 ? prev : existingCats));
        }
      })
      .finally(() => {
        if (active) setHydrating(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id, profile?.id]);

  const toggleCategory = (id: string) => {
    setStepError(null);
    setCategories((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const toggleDay = (day: string) => {
    setStepError(null);
    setAvailability((prev) => ({ ...prev, [day]: !prev[day] }));
  };

  const handleCountryChange = (cName: string) => {
    setCountry(cName);
    const found = COUNTRIES.find((c) => c.name === cName);
    if (found) setCurrency(found.currency);
  };

  const validateStep1 = () => {
    if (fullName.trim().length < 2) {
      setStepError('Enter your full personal name (at least 2 characters).');
      return false;
    }
    const phoneRes = validatePhoneNumber(phone);
    if (!phoneRes.valid) {
      setStepError(phoneRes.error || 'Enter a valid active phone number.');
      return false;
    }
    if (!country.trim()) {
      setStepError('Select your operating country.');
      return false;
    }
    if (city.trim().length < 2) {
      setStepError('Enter your city or town (e.g. Accra, Kumasi, Takoradi).');
      return false;
    }
    setStepError(null);
    return true;
  };

  const validateStep2 = () => {
    const biz = businessName.trim();
    if (biz.length < 2 || PLACEHOLDER_BIZ.has(biz.toLowerCase())) {
      setStepError('Enter your genuine Business or Trade Name.');
      return false;
    }
    const yrs = Number(experienceYears);
    if (Number.isNaN(yrs) || yrs < 0 || yrs > 60) {
      setStepError('Enter valid years of experience (0 to 60).');
      return false;
    }
    if (categories.length === 0) {
      setStepError('Select at least one trade or service category you offer.');
      return false;
    }
    if (bio.trim().length < 15 || bio.trim().toLowerCase() === PLACEHOLDER_BIO) {
      setStepError('Write a short professional bio (at least 15 characters) describing your work.');
      return false;
    }
    setStepError(null);
    return true;
  };

  const validateStep3 = () => {
    if (serviceArea.trim().length < 2) {
      setStepError('Enter at least one neighborhood or service area you cover.');
      return false;
    }
    if (!(Number(basePrice) > 0)) {
      setStepError(`Enter a starting base rate greater than 0 (${currency}).`);
      return false;
    }
    const hasDay = DAYS.some((d) => availability[d]);
    if (!hasDay) {
      setStepError('Select at least one day of the week you are available for bookings.');
      return false;
    }
    setStepError(null);
    return true;
  };

  const validateStep4 = () => {
    const cardRes = validateGhanaCard(ghanaCard);
    if (!cardRes.valid) {
      setVerificationError(cardRes.error || 'Please enter a valid Ghana Card ID.');
      return false;
    }
    const phoneRes = validatePhoneNumber(phone);
    if (!phoneRes.valid) {
      setVerificationError(phoneRes.error || 'Please enter a valid phone number.');
      return false;
    }
    if (!kycFirstnames.trim() || !kycSurname.trim()) {
      setVerificationError('Enter the First Name(s) and Surname printed on your Ghana Card.');
      return false;
    }
    if (!kycDob.trim()) {
      setVerificationError('Select your Date of Birth as printed on your Ghana Card.');
      return false;
    }
    if (!ghanaCardImageUrl) {
      setVerificationError('Please upload a clear front photo of your Ghana Card.');
      return false;
    }
    setVerificationError(null);
    return true;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    if (step === 3 && !validateStep3()) return;
    if (step < 4) {
      setStep(step + 1);
      return;
    }
    if (step === 4) {
      if (!validateStep4()) return;
      handleFinish(false);
    }
  };

  const handleFinish = async (skipIdForNow = false) => {
    if (!validateStep1()) { setStep(1); return; }
    if (!validateStep2()) { setStep(2); return; }
    if (!validateStep3()) { setStep(3); return; }

    const cardRes = validateGhanaCard(ghanaCard);
    const phoneRes = validatePhoneNumber(phone);
    if (!skipIdForNow && (!cardRes.valid || !phoneRes.valid || !ghanaCardImageUrl)) {
      setStep(4);
      validateStep4();
      return;
    }

    const cleanName = fullName.trim();
    const cleanCity = city.trim();
    const cleanBiz = businessName.trim();
    const cleanBio = bio.trim();
    const cleanArea = serviceArea.trim();
    const numericPrice = Number(basePrice) || 0;
    const numericYears = Math.max(0, Math.min(60, Math.round(Number(experienceYears) || 0)));
    const normalizedPhone = phoneRes.valid ? phoneRes.normalized : phone.trim();
    const normalizedCard = !skipIdForNow && cardRes.valid ? cardRes.normalized : null;
    const submittedCardImage = !skipIdForNow && ghanaCardImageUrl ? ghanaCardImageUrl : null;

    setSaving(true);
    setVerificationError(null);

    updateProviderData({
      fullName: cleanName,
      categories,
      businessName: cleanBiz,
      bio: cleanBio,
      serviceArea: cleanArea,
      pricingModel,
      basePrice: String(numericPrice),
      currency,
      phone: normalizedPhone,
      ghanaCardNumber: normalizedCard || '',
      ghanaCardImageUrl: submittedCardImage || '',
      availability,
    });

    const activeUserId = user?.id || profile?.id || userId || `provider-${Date.now()}`;
    let finalVerStatus: 'unverified' | 'pending' | 'verified' | 'rejected' =
      normalizedCard ? 'pending' : profile?.verification_status === 'verified' ? 'verified' : 'unverified';
    let finalIdVerified = finalVerStatus === 'verified';

    if (isSupabaseConfigured() && isValidUuid(activeUserId)) {
      try {
        const { error: profErr } = await api.updateProfile(activeUserId, {
          full_name: cleanName,
          role: 'provider',
          country,
          city: cleanCity,
          currency,
          phone: normalizedPhone,
          phone_verified: true,
          onboarding_complete: true,
        });

        if (profErr) {
          setVerificationError(profErr.message || 'Could not update personal profile.');
          setSaving(false);
          return;
        }

        const { error: provErr } = await api.saveProviderProfile(
          {
            user_id: activeUserId,
            business_name: cleanBiz,
            bio: cleanBio,
            experience_years: numericYears,
            service_area: cleanArea,
            pricing_model: pricingModel,
            base_price: numericPrice,
            currency,
            verification_status: finalVerStatus,
            id_verified: finalIdVerified,
            phone_verified: true,
            ghana_card_number: normalizedCard,
            ghana_card_image_url: submittedCardImage,
            verified_at: finalIdVerified ? undefined : null,
            availability,
          },
          categories
        );

        if (provErr) {
          if (provErr.code === '23505') {
            setVerificationError(
              'This Ghana Card number is already linked to another QuickFix provider account.'
            );
          } else {
            setVerificationError(provErr.message || 'Could not save provider business profile.');
          }
          setSaving(false);
          return;
        }

        // Run Hubtel NIA Ghana Card + MoMo Registered Name Cross-Check when ID details were submitted
        if (!skipIdForNow && normalizedCard) {
          const hubtelRes = await api.verifyGhanaKycWithHubtel({
            userId: activeUserId,
            ghanaCardNumber: normalizedCard,
            phone: normalizedPhone,
            momoChannel,
            surname: kycSurname.trim(),
            firstnames: kycFirstnames.trim(),
            gender: kycGender,
            dateOfBirth: kycDob.trim(),
            cardImageUrl: submittedCardImage,
            businessName: cleanBiz,
          });

          if (hubtelRes.mode === 'duplicate_card') {
            setVerificationError(hubtelRes.message);
            setSaving(false);
            return;
          }

          if (hubtelRes.verified) {
            finalVerStatus = 'verified';
            finalIdVerified = true;
          } else {
            finalVerStatus = 'pending';
            finalIdVerified = false;
            if (hubtelRes.mode === 'momo_name_mismatch' || hubtelRes.mode === 'ghana_card_mismatch') {
              setVerificationError(hubtelRes.message);
              // Still let them proceed if they want, or allow correcting details right here
              setSaving(false);
              return;
            }
          }
        }
      } catch (e: any) {
        setVerificationError(e?.message || 'Error saving provider profile to Supabase.');
        setSaving(false);
        return;
      }
    }

    setProfile({
      id: activeUserId,
      email: profile?.email || user?.email || providerData.email || 'provider@quickfix.app',
      full_name: cleanName,
      avatar_url: profile?.avatar_url || user?.user_metadata?.avatar_url || null,
      phone: normalizedPhone,
      phone_verified: true,
      ghana_card_number: normalizedCard,
      ghana_card_image_url: submittedCardImage,
      id_verified: finalIdVerified,
      verification_status: finalVerStatus,
      role: 'provider',
      country,
      city: cleanCity,
      currency,
      language: profile?.language || 'en',
      onboarding_complete: true,
    });

    setSaving(false);
    setStep(5);
  };

  const stepLabels = [
    { num: 1, title: 'Personal Profile', subtitle: 'Your name, phone & city' },
    { num: 2, title: 'Business Profile', subtitle: 'Trade name, skills & bio' },
    { num: 3, title: 'Area & Pricing', subtitle: 'Coverage, rates & schedule' },
    { num: 4, title: 'ID Verification', subtitle: 'Ghana Card & phone check' },
  ];

  const canReturnToSettings = !!(profile?.onboarding_complete && navState?.fromSwitch);

  return (
    <PageTransition>
      <div className="min-h-screen bg-sky-50/30 dark:bg-gray-950 flex flex-col justify-between py-6 lg:py-10 px-4 sm:px-6 transition-colors">
        <div className="max-w-5xl mx-auto w-full">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-[#38BDF8] flex items-center justify-center shadow-md shadow-sky-200 dark:shadow-none">
                <Wrench className="w-5 h-5 text-white" />
              </div>
              <span className="font-black text-lg tracking-tight text-gray-900 dark:text-white">
                QUICK<span className="text-[#38BDF8]">FIX</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {canReturnToSettings && step < 5 && (
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="text-xs font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-900 px-3 py-1.5 rounded-full border border-gray-200 dark:border-gray-700 hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
              )}
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400 bg-white dark:bg-gray-900 px-3 py-1.5 rounded-full border border-sky-200 dark:border-sky-800">
                Provider Setup Portal
              </span>
            </div>
          </div>

          {/* Switch / Incomplete Context Banner */}
          {(navState?.fromSwitch || navState?.fromIncomplete) && step < 5 && (
            <div className="mb-5 p-4 rounded-2xl bg-sky-50 dark:bg-sky-900/25 border border-sky-200 dark:border-sky-800 flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
              <div className="text-xs text-gray-700 dark:text-gray-200">
                <p className="font-extrabold text-[#0284C7] dark:text-sky-400">
                  Complete Your Personal & Business Profile to Activate Provider Mode
                </p>
                <p className="mt-0.5 text-[11px] text-gray-600 dark:text-gray-300">
                  {navState?.missing && navState.missing.length > 0
                    ? `Missing details: ${navState.missing.join(', ')}.`
                    : 'Fill in all required personal, business, pricing, and Ghana Card details below.'}
                </p>
              </div>
            </div>
          )}

          {/* Desktop 2-Column Wizard Layout */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl sm:rounded-4xl border border-sky-100 dark:border-gray-800 shadow-[0_12px_40px_rgba(56,189,248,0.08)] overflow-hidden">
            {step < 5 ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
                {/* Desktop Left Step Sidebar (4 cols) */}
                <div className="hidden lg:flex lg:col-span-4 bg-gradient-to-b from-sky-50 to-white dark:from-gray-900 dark:to-gray-900 p-8 flex-col justify-between border-r border-sky-100 dark:border-gray-800">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#0284C7] dark:text-sky-400 block mb-2">
                      Provider Onboarding
                    </span>
                    <h2 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight leading-snug mb-2">
                      {stepLabels[step - 1].title}
                    </h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-6">
                      {stepLabels[step - 1].subtitle}
                    </p>

                    <div className="space-y-3">
                      {stepLabels.map((s) => (
                        <button
                          key={s.num}
                          type="button"
                          onClick={() => {
                            if (s.num < step) {
                              setStepError(null);
                              setStep(s.num);
                            }
                          }}
                          className={`w-full text-left flex items-center gap-3 p-2.5 rounded-2xl transition ${
                            step === s.num
                              ? 'bg-white dark:bg-gray-800 shadow-sm border border-sky-200 dark:border-sky-800'
                              : s.num < step
                                ? 'opacity-90 hover:bg-white/60 dark:hover:bg-gray-800/60 cursor-pointer'
                                : 'opacity-65 cursor-default'
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              step > s.num
                                ? 'bg-green-500 text-white'
                                : step === s.num
                                  ? 'bg-[#38BDF8] text-white'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                            }`}
                          >
                            {step > s.num ? '✓' : s.num}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-gray-900 dark:text-white block leading-tight">
                              {s.title}
                            </span>
                            <span className="text-[10px] text-gray-400 block">
                              {s.subtitle}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-6 border-t border-sky-100 dark:border-gray-800 text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
                    <span>Bank-grade verified 70/30 escrow payouts</span>
                  </div>
                </div>

                {/* Right Form Column (8 cols) */}
                <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    {/* Mobile Progress Bar */}
                    <div className="lg:hidden mb-6">
                      <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-2">
                        <span>Step {step} of 4</span>
                        <span className="text-[#0284C7] dark:text-sky-400">{stepLabels[step - 1].title}</span>
                      </div>
                      <div className="w-full h-1.5 bg-sky-100 dark:bg-gray-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#38BDF8] transition-all duration-300"
                          style={{ width: `${(step / 4) * 100}%` }}
                        />
                      </div>
                    </div>

                    {hydrating && (
                      <div className="mb-4 px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-900/20 text-[11px] font-semibold text-[#0284C7] dark:text-sky-400 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading your saved details…
                      </div>
                    )}

                    <AnimatePresence mode="wait">
                      {/* STEP 1: PERSONAL PROFILE */}
                      {step === 1 && (
                        <motion.div
                          key="p-step-1"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="space-y-4"
                        >
                          <div className="flex items-center gap-2.5 pb-2 border-b border-sky-50 dark:border-gray-800">
                            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 flex items-center justify-center">
                              <User className="w-4 h-4" />
                            </div>
                            <div>
                              <h3 className="text-sm font-black text-gray-900 dark:text-white">
                                Personal Profile Details
                              </h3>
                              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                Enter your real name, active contact number, and city.
                              </p>
                            </div>
                          </div>

                          <div>
                            <label className="input-label dark:text-gray-300">
                              Full Personal Name <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="text"
                                value={fullName}
                                onChange={(e) => { setFullName(e.target.value); setStepError(null); }}
                                placeholder="e.g. Kwame Mensah"
                                className="input-field pl-11 dark:bg-gray-800 dark:border-gray-700 dark:text-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="input-label dark:text-gray-300">
                              Active Phone Number <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="tel"
                                value={phone}
                                onChange={(e) => { setPhone(e.target.value); setStepError(null); }}
                                placeholder="+233 24 123 4567"
                                className="input-field pl-11 dark:bg-gray-800 dark:border-gray-700 dark:text-white"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="input-label dark:text-gray-300">
                                Country <span className="text-red-500">*</span>
                              </label>
                              <select
                                value={country}
                                onChange={(e) => handleCountryChange(e.target.value)}
                                className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                              >
                                {COUNTRIES.map((c) => (
                                  <option key={c.code} value={c.name}>
                                    {c.flag} {c.name} ({c.currency})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="input-label dark:text-gray-300">
                                City / Town <span className="text-red-500">*</span>
                              </label>
                              <div className="relative">
                                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                  type="text"
                                  value={city}
                                  onChange={(e) => { setCity(e.target.value); setStepError(null); }}
                                  placeholder="e.g. Accra"
                                  className="input-field pl-11 dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {/* STEP 2: BUSINESS PROFILE & TRADES */}
                      {step === 2 && (
                        <motion.div
                          key="p-step-2"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="space-y-4"
                        >
                          <div className="flex items-center gap-2.5 pb-2 border-b border-sky-50 dark:border-gray-800">
                            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 flex items-center justify-center">
                              <Briefcase className="w-4 h-4" />
                            </div>
                            <div>
                              <h3 className="text-sm font-black text-gray-900 dark:text-white">
                                Business Profile & Trades
                              </h3>
                              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                Tell clients your trade name, years of experience, and specialties.
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="input-label dark:text-gray-300">
                                Business or Trade Name <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="text"
                                value={businessName}
                                onChange={(e) => { setBusinessName(e.target.value); setStepError(null); }}
                                placeholder="e.g. Mensah Plumbing & Borehole Works"
                                className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                              />
                            </div>
                            <div>
                              <label className="input-label dark:text-gray-300">
                                Experience (Years) <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={60}
                                value={experienceYears}
                                onChange={(e) => { setExperienceYears(e.target.value); setStepError(null); }}
                                placeholder="5"
                                className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="input-label dark:text-gray-300">
                              Primary Trades / Service Categories <span className="text-red-500">*</span>
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[195px] overflow-y-auto pr-1">
                              {SERVICE_CATEGORIES.map((cat) => {
                                const selected = categories.includes(cat.id);
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => toggleCategory(cat.id)}
                                    className={`p-2.5 rounded-2xl border text-left transition flex items-center gap-2 ${
                                      selected
                                        ? 'border-[#38BDF8] bg-sky-50/80 dark:bg-sky-900/30 shadow-sm ring-1 ring-[#38BDF8]'
                                        : 'border-gray-200 dark:border-gray-700 hover:border-sky-200'
                                    }`}
                                  >
                                    <span className="text-lg">{cat.icon}</span>
                                    <span className="text-[11px] font-bold text-gray-900 dark:text-white flex-1 truncate">
                                      {cat.label}
                                    </span>
                                    {selected && (
                                      <div className="w-4 h-4 rounded-full bg-[#38BDF8] text-white flex items-center justify-center shrink-0">
                                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                                      </div>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="input-label dark:text-gray-300">
                              Professional Bio & Services Offered <span className="text-red-500">*</span>
                            </label>
                            <textarea
                              rows={3}
                              value={bio}
                              onChange={(e) => { setBio(e.target.value); setStepError(null); }}
                              placeholder="Describe your trade certifications, tools, typical jobs completed, and workmanship guarantee..."
                              className="input-field resize-none dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                            />
                          </div>
                        </motion.div>
                      )}

                      {/* STEP 3: SERVICE AREA, PRICING & AVAILABILITY */}
                      {step === 3 && (
                        <motion.div
                          key="p-step-3"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="space-y-4"
                        >
                          <div>
                            <label className="input-label dark:text-gray-300">
                              Service Areas / Neighborhoods Covered <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="text"
                                value={serviceArea}
                                onChange={(e) => { setServiceArea(e.target.value); setStepError(null); }}
                                placeholder="e.g. East Legon, Osu, Tema, Spintex, Madina"
                                className="input-field pl-11 dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="input-label dark:text-gray-300">Pricing Model</label>
                              <select
                                value={pricingModel}
                                onChange={(e) => setPricingModel(e.target.value as any)}
                                className="input-field text-xs dark:bg-gray-800 dark:border-gray-700 dark:text-white"
                              >
                                {PRICING_MODELS.map((p) => (
                                  <option key={p.value} value={p.value}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="input-label dark:text-gray-300">
                                Starting Base Rate ({currency}) <span className="text-red-500">*</span>
                              </label>
                              <div className="relative">
                                <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                  type="number"
                                  min={1}
                                  value={basePrice}
                                  onChange={(e) => { setBasePrice(e.target.value); setStepError(null); }}
                                  placeholder="e.g. 150"
                                  className="input-field pl-11 text-xs dark:bg-gray-800 dark:border-gray-700 dark:text-white"
                                />
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="input-label dark:text-gray-300 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                              Weekly Availability <span className="text-red-500">*</span>
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {DAYS.map((day) => {
                                const active = availability[day];
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    onClick={() => toggleDay(day)}
                                    className={`p-2.5 rounded-2xl border font-bold text-xs transition ${
                                      active
                                        ? 'border-[#38BDF8] bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 ring-1 ring-[#38BDF8]'
                                        : 'border-gray-200 dark:border-gray-700 text-gray-400 hover:border-gray-300'
                                    }`}
                                  >
                                    {day} {active ? '✓' : ''}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {/* STEP 4: GHANA CARD & PHONE VERIFICATION */}
                      {step === 4 && (
                        <motion.div
                          key="p-step-4"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="space-y-4"
                        >
                          <GhanaCardVerificationForm
                            userId={user?.id || profile?.id || userId || 'provider'}
                            ghanaCard={ghanaCard}
                            onGhanaCardChange={(v) => { setGhanaCard(v); setVerificationError(null); }}
                            phone={phone}
                            onPhoneChange={(v) => { setPhone(v); setVerificationError(null); }}
                            momoChannel={momoChannel}
                            onMomoChannelChange={setMomoChannel}
                            firstnames={kycFirstnames}
                            onFirstnamesChange={(v) => { setKycFirstnames(v); setVerificationError(null); }}
                            surname={kycSurname}
                            onSurnameChange={(v) => { setKycSurname(v); setVerificationError(null); }}
                            gender={kycGender}
                            onGenderChange={setKycGender}
                            dateOfBirth={kycDob}
                            onDateOfBirthChange={(v) => { setKycDob(v); setVerificationError(null); }}
                            cardImageUrl={ghanaCardImageUrl}
                            onCardImageChange={setGhanaCardImageUrl}
                            error={verificationError}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {stepError && step < 4 && (
                      <div className="mt-4 p-3 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{stepError}</span>
                      </div>
                    )}
                  </div>

                  {/* Wizard Bottom Buttons */}
                  <div className="pt-6 border-t border-sky-100 dark:border-gray-800 flex items-center justify-between gap-3 mt-6">
                    {step > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStepError(null);
                          setStep(step - 1);
                        }}
                        className="flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 px-3 py-2"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back
                      </button>
                    ) : (
                      <div />
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      {step === 4 && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleFinish(true)}
                          className="text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline px-3 py-2 disabled:opacity-50"
                        >
                          Skip ID for now &amp; enter Provider Hub →
                        </button>
                      )}
                      <Button
                        size="lg"
                        isLoading={saving}
                        onClick={handleNext}
                        rightIcon={<ArrowRight className="w-5 h-5" />}
                        className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-bold py-3.5 px-8 shadow-md shadow-sky-200 dark:shadow-none"
                      >
                        {step === 4 ? 'Submit & Enter Provider Hub' : 'Next Step'}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* STEP 5: CELEBRATION */
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-10 px-6 max-w-md mx-auto"
              >
                <div className="w-20 h-20 rounded-3xl bg-gradient-brand mx-auto flex items-center justify-center shadow-lg shadow-sky-200 dark:shadow-none mb-6">
                  <Sparkles className="w-10 h-10 text-white animate-bounce-slow" />
                </div>
                <h1 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight mb-2">
                  Provider Profile Live! 🚀
                </h1>
                <p className="text-gray-500 dark:text-gray-400 text-xs max-w-xs mx-auto mb-6">
                  Welcome, <strong>{fullName}</strong>! Your business <strong>{businessName}</strong> is live in {serviceArea} — you can enter the Provider Hub right away.{' '}
                  {profile?.id_verified && profile?.verification_status === 'verified'
                    ? 'Your Verified ID badge is active.'
                    : profile?.verification_status === 'pending'
                      ? 'Your Ghana Card is pending QuickFix Admin review before your Verified ID badge appears.'
                      : 'You can submit your Ghana Card anytime from your Provider Hub or Settings to get your Verified ID badge.'}
                </p>

                <div className="p-4 rounded-3xl bg-sky-50 dark:bg-sky-900/20 border border-sky-200 dark:border-sky-800 text-left mb-6 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300">
                    <span>Personal Contact:</span>
                    <span className="text-gray-900 dark:text-white font-bold">{fullName} · {city}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300">
                    <span>Trades:</span>
                    <span className="text-gray-900 dark:text-white font-bold">{categories.join(', ')}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300">
                    <span>Base Rate:</span>
                    <span className="text-[#0284C7] dark:text-sky-400 font-bold">
                      {currency} {Number(basePrice).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300">
                    <span>Ghana Card:</span>
                    <span className="font-mono text-gray-900 dark:text-white font-bold">
                      {profile?.ghana_card_number ? maskGhanaCard(profile.ghana_card_number) : 'Submit later'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300">
                    <span>Verification:</span>
                    {profile?.id_verified && profile?.verification_status === 'verified' ? (
                      <span className="text-green-600 dark:text-green-400 font-bold">✓ Verified ID Active</span>
                    ) : profile?.verification_status === 'pending' ? (
                      <span className="text-sky-600 dark:text-sky-400 font-bold">⏳ Pending Admin Review</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-bold">Not verified yet</span>
                    )}
                  </div>
                </div>

                <Button
                  fullWidth
                  size="lg"
                  onClick={() => navigate('/home')}
                  rightIcon={<ArrowRight className="w-5 h-5" />}
                  className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-bold py-4 shadow-lg shadow-sky-200 dark:shadow-none"
                >
                  Go to Provider Dashboard
                </Button>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
