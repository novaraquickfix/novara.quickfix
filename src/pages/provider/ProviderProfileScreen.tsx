import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Star, ShieldCheck, MapPin, MessageSquare,
  AlertCircle, UserPlus, UserCheck, Share2
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { Button } from '../../components/ui/Button';
import { supabase, socialApi, isSupabaseConfigured, type ProviderReviewRecord } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import InitiateEscrowModal from '../../components/escrow/InitiateEscrowModal';
import { setProviderStructuredData, clearProviderStructuredData } from '../../components/seo/SeoManager';

interface ProviderData {
  id: string;
  userId: string;
  name: string;
  businessName: string;
  category: string;
  rating: number;
  reviewsCount: number;
  startingPrice: number;
  currency: string;
  pricingType: string;
  location: string;
  experience: string;
  verified: boolean;
  verificationStatus?: string;
  bio: string;
}

export default function ProviderProfileScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);
  const [provider, setProvider] = useState<ProviderData | null>(null);
  const [reviews, setReviews] = useState<ProviderReviewRecord[]>([]);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showBookModal, setShowBookModal] = useState(false);

  useEffect(() => {
    async function fetchProvider() {
      if (!id || !isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase
          .from('provider_profiles')
          .select(`
            id, user_id, business_name, bio, base_price, currency, pricing_model,
            rating, reviews_count, verification_status, id_verified, experience_years, service_area,
            profile:profiles!provider_profiles_user_id_fkey(
              full_name, country, city, avatar_url
            )
          `)
          .eq('id', id)
          .maybeSingle();

        if (data && !error) {
          const prof = Array.isArray(data.profile) ? data.profile[0] : data.profile;
          const providerPayload = {
            id: data.id,
            userId: data.user_id,
            name: prof?.full_name || 'Service Provider',
            businessName: data.business_name || 'Professional Service',
            category: 'Service Specialist',
            rating: data.rating || 5.0,
            reviewsCount: data.reviews_count || 0,
            startingPrice: data.base_price || 0,
            currency: data.currency || 'GHS',
            pricingType: data.pricing_model || 'project',
            location: prof?.city || data.service_area || 'Regional',
            experience: `${data.experience_years || 0} years experience`,
            verified: data.verification_status === 'verified' && !!data.id_verified,
            verificationStatus: data.verification_status || 'unverified',
            bio: data.bio || 'Service professional on QuickFix.',
          };
          setProvider(providerPayload);
          setProviderStructuredData(providerPayload);

          const [revRes, followed] = await Promise.all([
            socialApi.getReviewsForProvider(data.user_id),
            profile?.id ? socialApi.getFollowedProviderIds(profile.id) : Promise.resolve([]),
          ]);
          if (revRes.data) setReviews(revRes.data as ProviderReviewRecord[]);
          setFollowing(followed.includes(data.user_id));
        }
      } catch (err) {
        console.warn('Error loading provider:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchProvider();
    return () => {
      clearProviderStructuredData();
    };
  }, [id]);

  const handleBook = () => {
    if (!profile?.id) {
      notify('Sign In Required', 'Please sign in or sign up to request a booking');
      navigate('/auth/login', {
        state: {
          returnTo: `/provider/${id}`,
          notice: `Please sign in or sign up to book a service with ${provider?.businessName || 'this fixer'}.`,
        },
      });
      return;
    }
    setShowBookModal(true);
  };

  const handleShareProfile = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: provider?.businessName || 'QuickFix Pro',
          text: `Check out ${provider?.businessName || 'this fixer'} on QuickFix`,
          url,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard?.writeText(url);
      notify('Link Copied', 'Provider profile link copied');
    } catch {
      notify('Share Ready', url, 'info');
    }
  };

  return (
    <PageTransition>
      <div className="pb-24 max-w-4xl mx-auto px-4 sm:px-6 pt-5">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center text-gray-700 dark:text-gray-300 hover:bg-sky-100 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={handleShareProfile}
              className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center text-gray-700 dark:text-gray-300 hover:bg-sky-100 transition"
              title="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading && (
          <div className="py-20 text-center">
            <span className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin inline-block" />
            <p className="text-xs text-gray-400 mt-2">Loading provider profile...</p>
          </div>
        )}

        {!loading && !provider && (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-200 dark:border-gray-800 p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-7 h-7 text-amber-500" />
            </div>
            <h3 className="font-bold text-base text-gray-800 dark:text-gray-200">Provider Not Found</h3>
            <p className="text-xs text-gray-400 dark:text-gray-500 max-w-sm mx-auto mt-1 mb-5">
              This provider profile is either unavailable or has not completed verification.
            </p>
            <Button onClick={() => navigate('/search')} className="bg-[#38BDF8] text-white">
              Browse All Fixers
            </Button>
          </div>
        )}

        {!loading && provider && (
          <>
            {/* Hero Card */}
            <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 border border-sky-100 dark:border-gray-800 shadow-sm mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-3xl bg-[#38BDF8] text-white flex items-center justify-center text-2xl font-black shadow-md">
                    {provider.name.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl font-extrabold text-gray-900 dark:text-white leading-tight">
                        {provider.businessName}
                      </h1>
                      {provider.verified && <ShieldCheck className="w-5 h-5 text-[#38BDF8]" />}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                      Led by {provider.name} • {provider.experience}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-600 dark:text-gray-400">
                      <MapPin className="w-3.5 h-3.5 text-gray-400" />
                      <span>{provider.location}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center">
                  <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-center">
                    <div className="flex items-center justify-center gap-1 font-extrabold text-amber-700 dark:text-amber-400 text-sm">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      <span>{provider.rating}</span>
                    </div>
                    <span className="text-[10px] text-gray-500 dark:text-gray-400 font-semibold">{provider.reviewsCount} reviews</span>
                  </div>

                  {provider.verified ? (
                    <div className="p-3 rounded-2xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-center">
                      <span className="text-xs font-bold text-green-700 dark:text-green-400 flex items-center justify-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified ID
                      </span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 font-semibold">Ghana Card & Phone</span>
                    </div>
                  ) : provider.verificationStatus === 'pending' ? (
                    <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-900/20 border border-sky-200 dark:border-sky-800 text-center">
                      <span className="text-xs font-bold text-[#0284C7] dark:text-sky-400 block">Pending Review</span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 font-semibold">Awaiting Admin Approval</span>
                    </div>
                  ) : (
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-center">
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-400 block">Unverified ID</span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 font-semibold">Pending Ghana Card</span>
                    </div>
                  )}
                </div>
              </div>

              {provider.bio && (
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed bg-sky-50/50 dark:bg-gray-800 p-4 rounded-2xl border border-sky-100 dark:border-gray-700 mb-5">
                  {provider.bio}
                </p>
              )}

              {/* Action CTAs */}
              <div className="flex items-center gap-3 pt-2">
                <Button
                  fullWidth
                  size="lg"
                  onClick={handleBook}
                  className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-bold py-3.5 shadow-md shadow-sky-200"
                >
                  {`Request Booking (${provider.currency} ${provider.startingPrice.toLocaleString()})`}
                </Button>
                <button
                  onClick={async () => {
                    if (!profile?.id) {
                      notify('Sign In Required', 'Please sign in or sign up to follow providers');
                      navigate('/auth/login', { state: { returnTo: `/provider/${id}` } });
                      return;
                    }
                    const next = !following;
                    setFollowing(next);
                    if (next) await socialApi.followProvider(profile.id, provider.userId);
                    else await socialApi.unfollowProvider(profile.id, provider.userId);
                  }}
                  className={`p-3.5 rounded-2xl border transition flex items-center gap-1.5 text-xs font-bold ${
                    following
                      ? 'bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 border-sky-200 dark:border-sky-800'
                      : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                  }`}
                  title={following ? 'Following' : 'Follow Fixer'}
                >
                  {following ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span className="hidden sm:inline">{following ? 'Following' : 'Follow'}</span>
                </button>
                <button
                  onClick={() => {
                    if (!profile?.id) {
                      notify('Sign In Required', 'Please sign in or sign up to chat with this fixer');
                      navigate('/auth/login', {
                        state: {
                          returnTo: '/messages',
                          messageState: {
                            recipientId: provider.userId,
                            recipientName: provider.businessName,
                            jobTitle: `${provider.category || 'Service'} Inquiry`,
                          },
                          notice: `Please sign in or sign up to start chatting with ${provider.businessName}.`,
                        },
                      });
                      return;
                    }
                    navigate('/messages', {
                      state: {
                        recipientId: provider.userId,
                        recipientName: provider.businessName,
                        jobTitle: `${provider.category || 'Service'} Inquiry`,
                      },
                    });
                  }}
                  className="p-3.5 rounded-2xl bg-sky-50 dark:bg-gray-800 hover:bg-sky-100 text-[#0284C7] dark:text-sky-400 border border-sky-200 dark:border-gray-700 transition"
                  title="Chat Now"
                >
                  <MessageSquare className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Verified Client Reviews */}
            <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 border border-sky-100 dark:border-gray-800 shadow-sm mt-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-extrabold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  Client Reviews ({reviews.length})
                </h2>
              </div>
              {reviews.length === 0 ? (
                <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-6">
                  No verified job reviews yet. Complete an escrow booking to leave the first review!
                </p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-2xl bg-sky-50/40 dark:bg-gray-800/70 border border-sky-100/70 dark:border-gray-700"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-gray-900 dark:text-white">
                          {rev.seeker?.full_name || 'Verified Client'}
                        </span>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3 h-3 ${
                                s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300 dark:text-gray-600'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      {rev.comment && (
                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{rev.comment}</p>
                      )}
                      <span className="text-[10px] text-gray-400 mt-1 block">
                        {new Date(rev.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {provider && (
        <InitiateEscrowModal
          isOpen={showBookModal}
          onClose={() => setShowBookModal(false)}
          providerName={provider.businessName}
          providerId={provider.userId}
          defaultTitle={`${provider.businessName} Service`}
          defaultAmount={provider.startingPrice > 0 ? provider.startingPrice : undefined}
          currency={provider.currency}
          onEscrowCreated={(tx) => {
            notify('Booking Created', 'Continue to pay 70% safely');
            navigate('/messages', {
              state: {
                recipientId: provider.userId,
                recipientName: provider.businessName,
                jobTitle: tx.job_title,
                escrow: tx,
              },
            });
          }}
        />
      )}
    </PageTransition>
  );
}
