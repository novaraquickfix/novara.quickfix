import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin, Sparkles, Check, ArrowRight, ArrowLeft, Heart,
  Compass, ShieldCheck, CheckCircle2, Globe, Wrench
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { Button } from '../../components/ui/Button';
import { ProgressSteps } from '../../components/ui/ProgressSteps';
import { useAuthStore, useOnboardingStore } from '../../store/authStore';
import { COUNTRIES, SERVICE_CATEGORIES } from '../../lib/constants';
import { api, isSupabaseConfigured } from '../../lib/supabase';

export default function SeekerOnboarding() {
  const navigate = useNavigate();
  const { profile, setProfile, user } = useAuthStore();
  const { seekerData, updateSeekerData, userId } = useOnboardingStore();

  const [step, setStep] = useState(1);
  const [selectedCountry, setSelectedCountry] = useState(seekerData.country || profile?.country || 'Ghana');
  const [city, setCity] = useState(seekerData.city || profile?.city || '');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    seekerData.interests.length > 0 ? seekerData.interests : ['plumbing', 'electrical']
  );
  const [currency, setCurrency] = useState(profile?.currency || 'GHS');
  const [saving, setSaving] = useState(false);

  const toggleInterest = (id: string) => {
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleCountryChange = (countryName: string) => {
    setSelectedCountry(countryName);
    const found = COUNTRIES.find((c) => c.name === countryName);
    if (found) {
      setCurrency(found.currency);
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    updateSeekerData({
      country: selectedCountry,
      city,
      interests: selectedInterests,
    });

    const activeUserId = user?.id || userId || `seeker-${Date.now()}`;

    // If Supabase is active, persist to database
    if (isSupabaseConfigured() && user?.id) {
      try {
        await api.updateProfile(user.id, {
          role: 'seeker',
          country: selectedCountry,
          city,
          currency,
          onboarding_complete: true,
        });
        await api.saveSeekerInterests(user.id, selectedInterests);
      } catch (e) {
        console.warn('Error saving seeker profile to Supabase:', e);
      }
    }

    setProfile({
      id: activeUserId,
      email: user?.email || seekerData.email || 'user@quickfix.app',
      full_name: user?.user_metadata?.full_name || seekerData.fullName || 'QuickFix User',
      avatar_url: null,
      phone: profile?.phone || null,
      role: 'seeker',
      country: selectedCountry,
      city,
      currency,
      language: 'en',
      onboarding_complete: true,
    });

    setSaving(false);
    setStep(3); // Celebration
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-sky-50/30 flex flex-col justify-between py-6 lg:py-12 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto w-full">
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-[#38BDF8] flex items-center justify-center shadow-md shadow-sky-200">
                <Wrench className="w-5 h-5 text-white" />
              </div>
              <span className="font-black text-lg tracking-tight text-gray-900">
                QUICK<span className="text-[#38BDF8]">FIX</span>
              </span>
            </div>

            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0284C7] bg-white px-3 py-1.5 rounded-full border border-sky-200">
              Seeker Profile Setup
            </span>
          </div>

          {/* Desktop 2-Column Wizard Layout vs Mobile Flow */}
          <div className="bg-white rounded-3xl sm:rounded-4xl border border-sky-100 shadow-[0_12px_40px_rgba(56,189,248,0.08)] overflow-hidden">
            {step < 3 ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
                {/* Desktop Left Info Column (4 cols) */}
                <div className="hidden lg:flex lg:col-span-4 bg-gradient-to-b from-sky-50 to-white p-8 flex-col justify-between border-r border-sky-100">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#0284C7] block mb-2">
                      Step {step} of 2
                    </span>
                    <h2 className="text-2xl font-black text-gray-900 tracking-tight leading-snug mb-3">
                      {step === 1 ? 'Where are you located?' : 'Which services do you need?'}
                    </h2>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      {step === 1
                        ? 'We match you with qualified trade professionals right in your city and display transparent pricing in your currency.'
                        : 'Select the categories you frequently hire for so we can personalize your dashboard feed.'}
                    </p>
                  </div>

                  <div className="space-y-3 pt-6 border-t border-sky-100">
                    <div className="flex items-center gap-2.5 text-xs text-gray-600 font-semibold">
                      <div className="w-6 h-6 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center font-bold text-[11px]">
                        1
                      </div>
                      <span className={step === 1 ? 'text-[#0284C7] font-bold' : ''}>Location & Currency</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-gray-600 font-semibold">
                      <div className="w-6 h-6 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center font-bold text-[11px]">
                        2
                      </div>
                      <span className={step === 2 ? 'text-[#0284C7] font-bold' : ''}>Service Interests</span>
                    </div>
                  </div>
                </div>

                {/* Right Form Column (8 cols on desktop, 12 on mobile) */}
                <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    {/* Mobile Progress Bar */}
                    <div className="lg:hidden mb-6">
                      <div className="flex items-center justify-between text-xs font-bold text-gray-500 mb-2">
                        <span>Step {step} of 2</span>
                        <span className="text-[#0284C7]">{step === 1 ? 'Location' : 'Interests'}</span>
                      </div>
                      <div className="w-full h-1.5 bg-sky-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#38BDF8] transition-all duration-300"
                          style={{ width: `${(step / 2) * 100}%` }}
                        />
                      </div>
                    </div>

                    <AnimatePresence mode="wait">
                      {step === 1 && (
                        <motion.div
                          key="step-1"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="space-y-5"
                        >
                          <div>
                            <h3 className="text-xl font-black text-gray-900 tracking-tight lg:hidden">
                              Where are you located?
                            </h3>
                            <p className="text-xs text-gray-500 mt-1">
                              Choose your country and city to see verified providers near you.
                            </p>
                          </div>

                          <div>
                            <label className="input-label">Select Country</label>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                              {COUNTRIES.map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  onClick={() => handleCountryChange(c.name)}
                                  className={`p-3 rounded-2xl border text-left transition flex items-center gap-2.5 ${selectedCountry === c.name
                                    ? 'border-[#38BDF8] bg-sky-50/80 shadow-sm ring-1 ring-[#38BDF8]'
                                    : 'border-gray-200 hover:border-sky-200'
                                    }`}
                                >
                                  <span className="text-xl">{c.flag}</span>
                                  <div>
                                    <span className="text-xs font-bold text-gray-900 block leading-tight">
                                      {c.name}
                                    </span>
                                    <span className="text-[10px] text-gray-400 font-medium">
                                      {c.currency}
                                    </span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <label className="input-label">City or Neighborhood</label>
                            <div className="relative">
                              <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="text"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                placeholder="e.g. Lagos, Ikeja, Lekki, Accra, Nairobi"
                                className="input-field pl-11"
                              />
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {step === 2 && (
                        <motion.div
                          key="step-2"
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="space-y-4"
                        >
                          <div>
                            <h3 className="text-xl font-black text-gray-900 tracking-tight lg:hidden">
                              Which services do you need?
                            </h3>
                            <p className="text-xs text-gray-500 mt-1">
                              Tap the services you hire most often (select at least 1).
                            </p>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                            {SERVICE_CATEGORIES.map((cat) => {
                              const selected = selectedInterests.includes(cat.id);
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => toggleInterest(cat.id)}
                                  className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 relative ${selected
                                    ? 'border-[#38BDF8] bg-sky-50/80 shadow-sm ring-1 ring-[#38BDF8]'
                                    : 'border-gray-200 hover:border-sky-200'
                                    }`}
                                >
                                  <span className="text-2xl">{cat.icon}</span>
                                  <div className="flex-1 min-w-0">
                                    <span className="text-xs font-bold text-gray-900 block truncate">
                                      {cat.label}
                                    </span>
                                  </div>
                                  {selected && (
                                    <div className="w-4 h-4 rounded-full bg-[#38BDF8] text-white flex items-center justify-center shrink-0">
                                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Wizard Bottom Buttons */}
                  <div className="pt-6 border-t border-sky-100 flex items-center justify-between gap-3 mt-6">
                    {step > 1 ? (
                      <button
                        type="button"
                        onClick={() => setStep(step - 1)}
                        className="flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-gray-800 px-3 py-2"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back
                      </button>
                    ) : <div />}

                    <Button
                      size="lg"
                      isLoading={saving}
                      onClick={() => {
                        if (step === 1) setStep(2);
                        else handleFinish();
                      }}
                      rightIcon={<ArrowRight className="w-5 h-5" />}
                      className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-bold py-3.5 px-8 shadow-md shadow-sky-200"
                    >
                      {step === 1 ? 'Next: Service Interests' : 'Complete Setup'}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              /* STEP 3: CELEBRATION */
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-12 px-6 max-w-md mx-auto"
              >
                <div className="w-20 h-20 rounded-3xl bg-gradient-brand mx-auto flex items-center justify-center shadow-lg shadow-sky-200 mb-6">
                  <Sparkles className="w-10 h-10 text-white animate-bounce-slow" />
                </div>
                <h1 className="text-3xl font-black text-gray-900 tracking-tight mb-2">
                  You're Ready to Fix! 🎉
                </h1>
                <p className="text-gray-500 text-xs leading-relaxed max-w-xs mx-auto mb-6">
                  Welcome aboard! We've customized your feed with verified service pros in <strong>{city}, {selectedCountry}</strong>.
                </p>

                <Button
                  fullWidth
                  size="lg"
                  onClick={() => navigate('/home')}
                  rightIcon={<ArrowRight className="w-5 h-5" />}
                  className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-bold py-4 shadow-lg shadow-sky-200"
                >
                  Explore Verified Fixers
                </Button>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
