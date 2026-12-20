import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Clock, Send, ShieldCheck, MapPin, Sparkles, Calendar,
  MessageSquare, Zap, ChevronRight, Loader2, RefreshCw, AlertTriangle,
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { useAuthStore } from '../../store/authStore';
import { SendQuoteModal } from '../../components/modals/SendQuoteModal';
import { GhanaCardVerificationModal } from '../../components/verification/GhanaCardVerificationModal';
import { maskGhanaCard, checkProviderSetupComplete } from '../../lib/verification';
import {
  api,
  escrowApi,
  supabase,
  isSupabaseConfigured,
  isValidUuid,
} from '../../lib/supabase';
import type { EscrowTransaction } from '../../types/escrow';

type LiveJobRequest = {
  id: string;
  seeker_id: string;
  category_id: string;
  title: string;
  description: string | null;
  budget: number | null;
  currency: string;
  urgency: 'immediate' | 'this-week' | 'flexible';
  location_country: string | null;
  location_city: string | null;
  quotes_count: number;
  created_at: string;
  category?: { label?: string; icon?: string } | null;
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function ProviderHomeScreen() {
  const navigate = useNavigate();
  const { profile, setProfile } = useAuthStore();
  const [isOnline, setIsOnline] = useState(true);
  const [requests, setRequests] = useState<LiveJobRequest[]>([]);
  const [activeEscrows, setActiveEscrows] = useState<EscrowTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState<LiveJobRequest | null>(null);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);

  const hasGhanaCard = !!(profile?.ghana_card_number && profile?.id_verified && profile?.verification_status === 'verified');
  const hasPhone = !!(profile?.phone && (profile?.phone_verified ?? true));
  const isVerifiedId = hasGhanaCard && hasPhone;
  const isPendingReview = !isVerifiedId && profile?.verification_status === 'pending' && !!profile?.ghana_card_number;
  const isRejectedId = !isVerifiedId && profile?.verification_status === 'rejected';

  const firstName = profile?.full_name?.split(' ')[0] || 'Provider';
  const initial = profile?.full_name?.charAt(0)?.toUpperCase() || 'P';

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [reqRes, escRes, setupSnap] = await Promise.all([
        api.getOpenJobRequests(20),
        isValidUuid(profile?.id) ? escrowApi.getMyEscrows(profile!.id) : Promise.resolve({ data: [] }),
        isValidUuid(profile?.id)
          ? api.getProviderSetupSnapshot(profile!.id)
          : Promise.resolve({ providerProfile: null, categories: [] }),
      ]);
      const provRes = setupSnap.providerProfile;
      const setupStatus = checkProviderSetupComplete(profile, provRes, setupSnap.categories);

      // Only require onboarding if the user has no provider profile yet AND hasn't completed setup;
      // unverified or pending Admin approval never blocks entering the Provider Hub.
      if (
        profile &&
        isValidUuid(profile.id) &&
        !provRes &&
        (!profile.onboarding_complete || !setupStatus.complete)
      ) {
        navigate('/onboarding/provider', {
          replace: true,
          state: { fromIncomplete: true, missing: setupStatus.missing },
        });
        return;
      }

      if (provRes) {
        setIsOnline(provRes.is_online ?? true);
        if (profile && (
          provRes.ghana_card_number !== profile.ghana_card_number ||
          provRes.id_verified !== profile.id_verified ||
          provRes.verification_status !== profile.verification_status
        )) {
          setProfile({
            ...profile,
            ghana_card_number: provRes.ghana_card_number ?? profile.ghana_card_number,
            ghana_card_image_url: provRes.ghana_card_image_url ?? profile.ghana_card_image_url,
            id_verified: provRes.id_verified ?? profile.id_verified,
            verification_status: provRes.verification_status ?? profile.verification_status,
            phone_verified: provRes.phone_verified ?? profile.phone_verified,
          });
        }
      }
      if (reqRes.data) {
        // Exclude jobs created by the same user
        const list = (reqRes.data as LiveJobRequest[]).filter(
          (r) => r.seeker_id !== profile?.id
        );
        setRequests(list);
      }
      if (escRes.data) {
        setActiveEscrows(
          (escRes.data as EscrowTransaction[]).filter(
            (e) => !['released', 'refunded'].includes(e.status)
          )
        );
      }
    } catch (err) {
      console.warn('Error loading provider dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Realtime subscription for new job broadcasts
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const channel = supabase
      .channel('provider-job-broadcasts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'job_requests' },
        () => {
          loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  return (
    <PageTransition>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 md:pb-10">

        {/* ══ PROFILE HEADER CARD ══ */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center text-white font-black text-xl shadow-md shadow-sky-100">
                  {initial}
                </div>
                <span
                  className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white ${isOnline ? 'bg-green-500' : 'bg-gray-400'
                    }`}
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-black text-lg text-gray-900 dark:text-white">
                    {profile?.full_name || firstName}
                  </h1>
                  {isVerifiedId ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-700 bg-green-50 px-2.5 py-0.5 rounded-full border border-green-200">
                      <ShieldCheck className="w-3 h-3" />
                      Verified ID
                    </span>
                  ) : isPendingReview ? (
                    <button
                      type="button"
                      onClick={() => setVerifyModalOpen(true)}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0284C7] bg-sky-50 hover:bg-sky-100 px-2.5 py-0.5 rounded-full border border-sky-200 transition"
                    >
                      <Clock className="w-3 h-3" />
                      ID Pending Review
                    </button>
                  ) : isRejectedId ? (
                    <button
                      type="button"
                      onClick={() => setVerifyModalOpen(true)}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-0.5 rounded-full border border-rose-200 transition"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      ID Rejected · Re-submit
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVerifyModalOpen(true)}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-200 transition"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      Verify Ghana Card & Phone
                    </button>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {isOnline ? '🟢 Available for bookings' : '⚪ Offline — not receiving jobs'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-end sm:self-center">
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                {isOnline ? 'Accepting Jobs' : 'Paused'}
              </span>
              <button
                type="button"
                onClick={async () => {
                  const next = !isOnline;
                  setIsOnline(next);
                  if (profile?.id) await api.setProviderOnlineStatus(profile.id, next);
                }}
                className={`relative w-12 h-7 rounded-full transition-colors focus:outline-none ${isOnline ? 'bg-[#38BDF8]' : 'bg-gray-300'
                  }`}
                aria-label="Toggle availability"
              >
                <motion.div
                  animate={{ x: isOnline ? 20 : 2 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className="w-5 h-5 rounded-full bg-white shadow-sm"
                />
              </button>
            </div>
          </div>
        </div>

        {/* ══ GHANA CARD VERIFICATION PROMPT (IF UNVERIFIED / PENDING / REJECTED) ══ */}
        {!isVerifiedId && (
          <div
            className={`mb-6 rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isPendingReview
                ? 'bg-sky-50/90 dark:bg-sky-900/20 border-sky-200 dark:border-sky-800'
                : isRejectedId
                  ? 'bg-rose-50/90 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800'
                  : 'bg-amber-50/90 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isPendingReview
                    ? 'bg-sky-100 dark:bg-sky-900/40 text-[#0284C7] dark:text-sky-300'
                    : isRejectedId
                      ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                      : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isPendingReview ? <Clock className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h3
                  className={`text-xs font-extrabold ${
                    isPendingReview
                      ? 'text-sky-900 dark:text-sky-200'
                      : isRejectedId
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {isPendingReview
                    ? `Ghana Card Under Admin Review (${maskGhanaCard(profile?.ghana_card_number)})`
                    : isRejectedId
                      ? 'Ghana Card Submission Rejected'
                      : 'Ghana Card & Phone Verification Required'}
                </h3>
                <p
                  className={`text-[11px] mt-0.5 ${
                    isPendingReview
                      ? 'text-sky-700 dark:text-sky-300'
                      : isRejectedId
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isPendingReview
                    ? 'QuickFix Admin is reviewing your uploaded Ghana Card photo. Your Verified ID badge will appear automatically once approved.'
                    : isRejectedId
                      ? 'Your previous Ghana Card photo or details could not be verified. Please upload a clearer card photo and re-submit.'
                      : 'Submit your Ghana Card ID, Phone Number, and front card photo for Admin approval to earn your Verified ID badge.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVerifyModalOpen(true)}
              className="shrink-0 px-4 py-2 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-sm transition"
            >
              {isPendingReview ? 'Update Submission' : isRejectedId ? 'Re-submit ID' : 'Verify ID Now'}
            </button>
          </div>
        )}

        {/* ══ DESKTOP 2-COLUMN LAYOUT ══ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">

          {/* ── LEFT: Incoming job broadcasts ── */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-black text-base text-gray-900 dark:text-white flex items-center gap-2">
                  Job Broadcasts
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                </h2>
                <p className="text-xs text-gray-400">Live requests from clients in your area</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadData}
                  className="w-8 h-8 rounded-xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 flex items-center justify-center text-gray-500 hover:text-[#0284C7] transition"
                  title="Refresh broadcasts"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <span className="text-xs font-bold text-[#0284C7] bg-sky-50 dark:bg-sky-900/30 px-3 py-1 rounded-full border border-sky-100 dark:border-sky-800">
                  {requests.length} Open
                </span>
              </div>
            </div>

            {loading && requests.length === 0 ? (
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 py-16 flex justify-center">
                <Loader2 className="w-6 h-6 text-[#38BDF8] animate-spin" />
              </div>
            ) : requests.length === 0 ? (
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700 py-16 px-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-6 h-6 text-[#38BDF8]" />
                </div>
                <h3 className="font-bold text-gray-700 dark:text-gray-300 text-sm mb-1">No job requests yet</h3>
                <p className="text-xs text-gray-400 leading-relaxed max-w-xs mx-auto">
                  Make sure you're set to <strong>Online</strong> and your profile is complete — clients will start broadcasting jobs to you.
                </p>
                <button
                  onClick={() => navigate('/profile')}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
                >
                  Complete Profile <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => {
                  const isImmediate = req.urgency === 'immediate';
                  const loc = [req.location_city, req.location_country].filter(Boolean).join(', ') || 'Location flexible';
                  const catLabel = req.category?.label || req.category_id || 'Service';

                  return (
                    <div
                      key={req.id}
                      className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm hover:shadow-md transition"
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 border border-sky-100 dark:border-sky-800">
                              {catLabel}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isImmediate
                                ? 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                                : 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
                                }`}
                            >
                              {req.urgency === 'immediate' ? 'Urgent' : req.urgency === 'this-week' ? 'This Week' : 'Flexible'}
                            </span>
                            <span className="text-[10px] text-gray-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {timeAgo(req.created_at)}
                            </span>
                          </div>
                          <h3 className="font-extrabold text-base text-gray-900 dark:text-white">{req.title}</h3>
                        </div>

                        {req.budget != null && (
                          <div className="text-right shrink-0">
                            <span className="text-[10px] text-gray-400 block">Budget</span>
                            <span className="font-black text-sm text-green-600 dark:text-green-400">
                              {req.currency || profile?.currency || 'GHS'} {Number(req.budget).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </div>

                      {req.description && (
                        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3 line-clamp-2">
                          {req.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#38BDF8]" /> {loc}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              navigate('/messages', {
                                state: {
                                  recipientId: req.seeker_id,
                                  recipientName: 'Client',
                                  jobTitle: req.title,
                                },
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-gray-700 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-gray-800 transition"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> Chat
                          </button>
                          <button
                            onClick={() => setSelectedRequest(req)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold shadow-sm shadow-sky-200 transition"
                          >
                            <Send className="w-3.5 h-3.5" /> Send Quote
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── RIGHT SIDEBAR ── */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#38BDF8]" />
                  Active Jobs
                </h3>
                <span className="text-[10px] font-bold text-gray-400 bg-gray-50 dark:bg-gray-800 px-2 py-0.5 rounded-full border border-gray-100 dark:border-gray-700">
                  {activeEscrows.length > 0 ? `${activeEscrows.length} Active` : 'None yet'}
                </span>
              </div>

              {activeEscrows.length === 0 ? (
                <div className="py-8 text-center">
                  <Calendar className="w-8 h-8 text-gray-200 dark:text-gray-700 mx-auto mb-2" />
                  <p className="text-xs text-gray-400">No appointments scheduled</p>
                </div>
              ) : (
                <div className="space-y-2 mb-3">
                  {activeEscrows.slice(0, 3).map((esc) => (
                    <div
                      key={esc.id}
                      className="p-3 rounded-xl bg-sky-50/50 dark:bg-gray-800 border border-sky-100 dark:border-gray-700"
                    >
                      <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                        {esc.job_title || 'Service Job'}
                      </p>
                      <p className="text-[10px] text-[#0284C7] dark:text-sky-400 font-semibold mt-0.5">
                        {esc.currency} {esc.total_amount.toLocaleString()} · {esc.status.replace('_', ' ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={() => navigate('/bookings')}
                className="mt-2 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
              >
                View All Jobs <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm">
              <h3 className="font-bold text-sm text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <ShieldCheck className={`w-4 h-4 ${isVerifiedId ? 'text-green-500' : 'text-amber-500'}`} />
                ID Verification
              </h3>
              <div className="space-y-2">
                {[
                  {
                    label: 'Ghana Card ID',
                    ok: hasGhanaCard,
                    statusText: hasGhanaCard ? maskGhanaCard(profile?.ghana_card_number) : 'Required',
                  },
                  {
                    label: 'SIM / Phone Number',
                    ok: hasPhone,
                    statusText: hasPhone ? '✓ Verified' : 'Required',
                  },
                  {
                    label: 'Verified ID Badge',
                    ok: isVerifiedId,
                    statusText: isVerifiedId ? '✓ Active' : 'Pending',
                  },
                ].map(({ label, ok, statusText }) => (
                  <div
                    key={label}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs ${ok
                      ? 'bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800'
                      : 'bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700'
                      }`}
                  >
                    <span className={`font-medium ${ok ? 'text-green-800 dark:text-green-300' : 'text-gray-600 dark:text-gray-300'}`}>
                      {label}
                    </span>
                    <span className={`font-bold font-mono text-[11px] ${ok ? 'text-green-700 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {statusText}
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => setVerifyModalOpen(true)}
                className={`mt-3 w-full py-2.5 rounded-xl text-xs font-bold transition ${
                  isVerifiedId
                    ? 'bg-sky-50 dark:bg-gray-800 text-[#0284C7] dark:text-sky-400 hover:bg-sky-100'
                    : 'bg-[#38BDF8] hover:bg-[#0EA5E9] text-white shadow-sm shadow-sky-200/50'
                }`}
              >
                {isVerifiedId ? 'Update Verified ID' : 'Verify Ghana Card & SIM'}
              </button>
            </div>

            <div className="rounded-2xl p-4 bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800">
              <div className="flex items-center gap-2 mb-1.5">
                <Zap className="w-4 h-4 text-[#38BDF8]" />
                <span className="text-xs font-bold text-gray-800 dark:text-gray-200">Pro Tip</span>
              </div>
              <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed">
                Providers who respond within <strong>5 minutes</strong> receive{' '}
                <strong className="text-[#0284C7]">3× more bookings</strong>.
              </p>
            </div>
          </aside>
        </div>
      </div>

      <SendQuoteModal
        isOpen={!!selectedRequest}
        onClose={() => setSelectedRequest(null)}
        request={selectedRequest}
        onSent={() => {
          setSelectedRequest(null);
          loadData();
        }}
      />

      <GhanaCardVerificationModal
        isOpen={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        onVerified={loadData}
      />
    </PageTransition>
  );
}
