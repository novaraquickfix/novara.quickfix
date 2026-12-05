import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles, Plus, PlusSquare, SlidersHorizontal, Loader2,
  WifiOff, RefreshCw
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { PostCard, type ShowcasePost } from '../../components/feed/PostCard';
import { CreatePostModal } from '../../components/feed/CreatePostModal';
import { useAuthStore } from '../../store/authStore';
import { showcaseApi, socialApi, isSupabaseConfigured, supabase } from '../../lib/supabase';
import { SERVICE_CATEGORIES } from '../../lib/constants';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const GRADIENTS = [
  'from-cyan-400 to-cyan-600',
  'from-blue-400 to-blue-600',
  'from-purple-400 to-purple-600',
  'from-amber-400 to-amber-600',
  'from-rose-400 to-rose-600',
  'from-green-400 to-green-600',
  'from-indigo-400 to-indigo-600',
  'from-orange-400 to-orange-600',
];

function getGradient(id: string) {
  return GRADIENTS[(id?.charCodeAt(0) ?? 0) % GRADIENTS.length];
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function transformPost(raw: any, likedIds: Set<string>): ShowcasePost {
  const provider = Array.isArray(raw.provider) ? raw.provider[0] : raw.provider;
  const meta = Array.isArray(raw.provider_meta) ? raw.provider_meta[0] : raw.provider_meta;
  const fullName: string = provider?.full_name ?? 'Provider';
  const bizName: string = meta?.business_name ?? fullName;
  const catLabel = SERVICE_CATEGORIES.find((c) => c.id === raw.category_id)?.label ?? raw.category_id ?? 'Trade Services';
  const city = raw.location_city || provider?.city;
  const country = raw.location_country || provider?.country;
  const location = [city, country].filter(Boolean).join(', ');

  return {
    id: raw.id,
    providerId: raw.provider_id,
    providerName: fullName,
    businessName: bizName || fullName,
    providerInitial: (bizName || fullName).charAt(0).toUpperCase(),
    avatarGradient: getGradient(raw.provider_id),
    verified: meta?.verification_status === 'verified' && !!meta?.id_verified,
    categoryLabel: catLabel,
    location,
    caption: raw.caption ?? '',
    mediaUrls: raw.media_urls ?? [],
    mediaType: raw.media_type ?? 'image',
    likesCount: raw.likes_count ?? 0,
    commentsCount: raw.comments_count ?? 0,
    timeAgo: timeAgo(raw.created_at),
    liked: likedIds.has(raw.id),
    saved: false,
  };
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function FeedScreen() {
  const [searchParams] = useSearchParams();
  const targetPostId = searchParams.get('post');

  const { profile } = useAuthStore();
  const isProvider = profile?.role === 'provider';
  const userId = profile?.id ?? null;

  const [posts, setPosts] = useState<ShowcasePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // ── Deep link auto-scroll to post ──────────────────────────────────────
  useEffect(() => {
    if (!targetPostId || loading || posts.length === 0) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`post-${targetPostId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [targetPostId, loading, posts]);

  useEffect(() => {
    if (userId) {
      socialApi.getFollowedProviderIds(userId).then((ids) => setFollowedIds(new Set(ids)));
    }
  }, [userId]);

  const handleToggleFollow = async (providerId: string) => {
    if (!userId) return;
    const isFollowing = followedIds.has(providerId);
    setFollowedIds((prev) => {
      const next = new Set(prev);
      if (isFollowing) next.delete(providerId);
      else next.add(providerId);
      return next;
    });
    if (isFollowing) {
      await socialApi.unfollowProvider(userId, providerId);
    } else {
      await socialApi.followProvider(userId, providerId);
    }
  };

  // ── Fetch posts ────────────────────────────────────────────────────────
  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (!isSupabaseConfigured()) {
      setLoading(false);
      setError('no-supabase');
      return;
    }

    try {
      const { data, error: fetchErr } = await showcaseApi.getPosts({
        limit: 30,
        categoryId: activeCategory === 'following' ? 'all' : activeCategory,
      });

      if (fetchErr) throw fetchErr;

      // If target post from shared link is not in the latest posts, fetch it directly
      if (targetPostId && data && !data.some((p: any) => p.id === targetPostId)) {
        try {
          const { data: targetData } = await showcaseApi.getPost(targetPostId);
          if (targetData) {
            data.unshift(targetData);
          }
        } catch (e) {
          console.warn('Could not fetch target post:', e);
        }
      }

      if (!data || data.length === 0) {
        setPosts([]);
        setLoading(false);
        return;
      }

      // Fetch which posts the current user has liked
      const postIds = data.map((p: any) => p.id);
      let likedIds = new Set<string>();
      if (userId) {
        const { data: likes } = await showcaseApi.getUserLikedIds(userId, postIds);
        likes?.forEach((l: { post_id: string }) => likedIds.add(l.post_id));
      }

      setPosts(data.map((raw: any) => transformPost(raw, likedIds)));
    } catch (err: any) {
      console.error('Feed fetch error:', err);
      setError('fetch-failed');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, userId]);

  // ── Initial load + re-fetch on category change or profile location change ────
  useEffect(() => {
    fetchPosts();
  }, [fetchPosts, profile?.city, profile?.country]);

  // ── Realtime subscription ─────────────────────────────────────────────
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    // Clean up previous channel
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    const channel = supabase
      .channel('showcase_feed_realtime')
      // New post published
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'showcase_posts' },
        async (payload) => {
          const { data } = await showcaseApi.getPost(payload.new.id);
          if (data) {
            setPosts((prev) => [transformPost(data, new Set()), ...prev]);
          }
        }
      )
      // Post updated (e.g. location changed in settings or inline)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'showcase_posts' },
        (payload) => {
          setPosts((prev) =>
            prev.map((p) => {
              if (p.id !== payload.new.id) return p;
              const newLocation = [payload.new.location_city, payload.new.location_country]
                .filter(Boolean)
                .join(', ');
              return {
                ...p,
                location: newLocation || p.location,
                caption: payload.new.caption ?? p.caption,
              };
            })
          );
        }
      )
      // Post deleted
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'showcase_posts' },
        (payload) => {
          setPosts((prev) => prev.filter((p) => p.id !== payload.old.id));
        }
      )
      // Like added → increment count
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'post_likes' },
        (payload) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === payload.new.post_id
                ? { ...p, likesCount: p.likesCount + 1 }
                : p
            )
          );
        }
      )
      // Like removed → decrement count
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'post_likes' },
        (payload) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === payload.old.post_id
                ? { ...p, likesCount: Math.max(0, p.likesCount - 1) }
                : p
            )
          );
        }
      )
      // New comment → increment count
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'post_comments' },
        (payload) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === payload.new.post_id
                ? { ...p, commentsCount: p.commentsCount + 1 }
                : p
            )
          );
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, []);

  // ── Post deleted locally ───────────────────────────────────────────────
  const handleDelete = (id: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== id));
  };

  // ── Filter by category / following (client-side after fetch) ───────────
  const filtered = activeCategory === 'all'
    ? posts
    : activeCategory === 'following'
    ? posts.filter((p) => followedIds.has(p.providerId))
    : posts.filter((p) => {
        const cat = SERVICE_CATEGORIES.find((c) => c.id === activeCategory);
        return cat ? p.categoryLabel === cat.label : true;
      });

  return (
    <PageTransition>
      <div className="max-w-xl mx-auto px-0 sm:px-4 py-3 sm:py-5 pb-28 md:pb-10">

        {/* ── Header ──────────────────────────────────────────────── */}
        <div className="flex items-center justify-between mb-4 px-4 sm:px-0 pr-11 md:pr-0">
          <div>
            <h1 className="font-black text-xl text-gray-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#38BDF8]" />
              Work Showcase
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {isProvider
                ? 'Share your work · Grow your client base'
                : 'Real work by verified artisans near you'}
            </p>
          </div>
          {isProvider && (
            <button
              onClick={() => setCreateOpen(true)}
              title="Post Work"
              aria-label="Post Work"
              className="w-9 h-9 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white flex items-center justify-center shadow-md shadow-sky-200/50 transition active:scale-95 shrink-0"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>
          )}
        </div>

        {/* ── Category pills ───────────────────────────────────────── */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar mb-4 px-4 sm:px-0">
          <Pill label="All" active={activeCategory === 'all'} onClick={() => setActiveCategory('all')} />
          <Pill
            label={`Following${followedIds.size > 0 ? ` (${followedIds.size})` : ''}`}
            active={activeCategory === 'following'}
            onClick={() => setActiveCategory('following')}
          />
          {SERVICE_CATEGORIES.map((cat) => (
            <Pill
              key={cat.id}
              label={`${cat.icon} ${cat.label}`}
              active={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
            />
          ))}
        </div>

        {/* ── States ──────────────────────────────────────────────── */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="w-8 h-8 text-[#38BDF8] animate-spin" />
            <p className="text-xs text-gray-400">Loading showcase…</p>
          </div>

        ) : error === 'no-supabase' ? (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-amber-200 dark:border-amber-800 py-16 px-6 text-center">
            <WifiOff className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h3 className="font-bold text-gray-800 dark:text-gray-200 text-sm mb-1">Database not connected</h3>
            <p className="text-xs text-gray-400 leading-relaxed max-w-xs mx-auto">
              Add your Supabase URL and anon key to <code className="bg-gray-100 px-1 rounded">.env</code> and run the
              showcase SQL to enable the feed.
            </p>
          </div>

        ) : error === 'fetch-failed' ? (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-red-100 dark:border-red-900 py-16 px-6 text-center">
            <SlidersHorizontal className="w-10 h-10 text-red-300 mx-auto mb-3" />
            <h3 className="font-bold text-gray-800 text-sm mb-1">Failed to load posts</h3>
            <p className="text-xs text-gray-400 mb-4">Check your connection and try again.</p>
            <button
              onClick={fetchPosts}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>

        ) : filtered.length === 0 ? (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700 py-16 px-6 text-center">
            <PlusSquare className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            {isProvider ? (
              <>
                <h3 className="font-bold text-gray-800 text-sm mb-1">Share your first piece of work</h3>
                <p className="text-xs text-gray-400 leading-relaxed mb-5 max-w-xs mx-auto">
                  Post photos or videos of completed jobs. Clients will discover you, like, comment and reach out directly.
                </p>
                <button
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#38BDF8] text-white text-xs font-bold shadow-md shadow-sky-200/50 hover:bg-[#0EA5E9] transition"
                >
                  <PlusSquare className="w-3.5 h-3.5" />
                  Post Work Now
                </button>
              </>
            ) : (
              <>
                <h3 className="font-bold text-gray-800 text-sm mb-1">No posts yet</h3>
                <p className="text-xs text-gray-400 leading-relaxed max-w-xs mx-auto">
                  Providers haven't posted work in this category yet. Check back soon!
                </p>
              </>
            )}
          </div>

        ) : (
          /* ── Posts feed ─────────────────────────────────────────── */
          <div className="space-y-4 sm:space-y-6">
            {filtered.map((post, i) => {
              const isTarget = post.id === targetPostId;
              return (
                <motion.div
                  key={post.id}
                  id={`post-${post.id}`}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.05, 0.3) }}
                  className={isTarget ? 'rounded-none sm:rounded-3xl ring-2 ring-[#38BDF8] shadow-lg shadow-sky-500/10' : ''}
                >
                  <PostCard
                    post={post}
                    currentUserId={userId}
                    following={followedIds.has(post.providerId)}
                    onToggleFollow={handleToggleFollow}
                    onDelete={handleDelete}
                  />
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Create post modal ──────────────────────────────────────── */}
      <CreatePostModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onPosted={fetchPosts}
      />
    </PageTransition>
  );
}

function Pill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-1.5 rounded-2xl text-xs font-semibold shrink-0 transition ${
        active
          ? 'bg-[#38BDF8] text-white shadow-sm'
          : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
      }`}
    >
      {label}
    </button>
  );
}
