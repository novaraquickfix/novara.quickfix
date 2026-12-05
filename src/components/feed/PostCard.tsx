import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Heart, MessageCircle, Share2, ShieldCheck, MapPin,
  MoreHorizontal, Bookmark, ExternalLink, Play,
  Trash2, UserPlus, UserCheck
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured, showcaseApi } from '../../lib/supabase';
import { SharePostModal } from './SharePostModal';
import { CommentsModal } from './CommentsModal';

// ─── Types ───────────────────────────────────────────────────────────────────
export interface ShowcasePost {
  id: string;
  providerId: string;
  providerName: string;
  businessName: string;
  providerInitial: string;
  avatarGradient: string;
  verified: boolean;
  categoryLabel: string;
  location: string;
  caption: string;
  mediaUrls: string[];
  mediaType: 'image' | 'video' | 'mixed';
  likesCount: number;
  commentsCount: number;
  timeAgo: string;
  liked: boolean;
  saved: boolean;
}

export interface UIComment {
  id: string;
  userName: string;
  initial: string;
  text: string;
  timeAgo: string;
}

interface PostCardProps {
  post: ShowcasePost;
  currentUserId: string | null;
  following?: boolean;
  onToggleFollow?: (providerId: string) => void;
  onDelete?: (id: string) => void;
}

// ─── Component ───────────────────────────────────────────────────────────────
export function PostCard({ post, currentUserId, following = false, onToggleFollow, onDelete }: PostCardProps) {
  const { profile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);
  const navigate = useNavigate();

  // Local optimistic state
  const [liked, setLiked] = useState(post.liked);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [saved, setSaved] = useState(() => {
    try {
      const raw = localStorage.getItem(`quickfix_saved_posts_${currentUserId || 'guest'}`);
      const ids: string[] = raw ? JSON.parse(raw) : [];
      return ids.includes(post.id);
    } catch {
      return post.saved;
    }
  });
  // Modals & Menu
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isOwnPost = currentUserId === post.providerId;

  const [locationLabel, setLocationLabel] = useState(() => {
    if (isOwnPost && profile?.city) {
      return [profile.city, profile.country].filter(Boolean).join(', ') || post.location;
    }
    return post.location;
  });
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationInput, setLocationInput] = useState(post.location.split(',')[0]?.trim() || '');
  const [currentMedia, setCurrentMedia] = useState(0);

  // Keep location in sync with post.location and profile updates from settings
  useEffect(() => {
    if (isOwnPost && profile?.city) {
      const liveLoc = [profile.city, profile.country].filter(Boolean).join(', ');
      if (liveLoc) {
        setLocationLabel(liveLoc);
        return;
      }
    }
    setLocationLabel(post.location);
  }, [post.location, profile?.city, profile?.country, isOwnPost]);

  // ── Like toggle ─────────────────────────────────────────────────────────
  const handleLike = useCallback(async () => {
    if (!currentUserId) return;
    const newLiked = !liked;
    // Optimistic UI
    setLiked(newLiked);
    setLikesCount((n) => n + (newLiked ? 1 : -1));

    if (isSupabaseConfigured()) {
      if (newLiked) {
        await showcaseApi.likePost(post.id, currentUserId);
      } else {
        await showcaseApi.unlikePost(post.id, currentUserId);
      }
    }
  }, [liked, currentUserId, post.id]);

  // ── Open comments modal ──────────────────────────────────────────────────
  const handleOpenComments = useCallback(() => {
    setCommentsOpen(true);
  }, []);

  // ── Share ────────────────────────────────────────────────────────────────
  const handleShare = () => setShareOpen(true);

  const handleToggleSave = () => {
    const next = !saved;
    setSaved(next);
    try {
      const key = `quickfix_saved_posts_${currentUserId || 'guest'}`;
      const raw = localStorage.getItem(key);
      const ids: string[] = raw ? JSON.parse(raw) : [];
      const updated = next ? [...new Set([...ids, post.id])] : ids.filter((id) => id !== post.id);
      localStorage.setItem(key, JSON.stringify(updated));
    } catch {
      // ignore
    }
    notify(next ? 'Post Saved' : 'Removed from Saved', next ? 'Saved to your bookmarks' : undefined);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const city = locationInput.trim();
    if (!city) return;
    if (isSupabaseConfigured()) {
      await showcaseApi.updatePostLocation(post.id, city);
    }
    setLocationLabel(city);
    setEditingLocation(false);
    notify('Location Updated', `Post location set to ${city}`);
  };

  // ── Delete ───────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!window.confirm('Delete this post?')) return;
    if (isSupabaseConfigured()) {
      await showcaseApi.deletePost(post.id);
    }
    onDelete?.(post.id);
    setMenuOpen(false);
  };

  return (
    <article className="w-full bg-white/75 dark:bg-gray-900/75 backdrop-blur-2xl border-y sm:border border-white/60 dark:border-white/10 sm:rounded-3xl shadow-[0_8px_32px_rgba(56,189,248,0.06)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] overflow-hidden transition-all duration-200">

      {/* ── Provider header ──────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
        <button
          onClick={() => navigate(`/provider/${post.providerId}`)}
          className="flex items-center gap-3 group"
        >
          <div
            className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${post.avatarGradient} flex items-center justify-center text-white font-black text-sm shadow-sm group-hover:scale-105 transition-transform`}
          >
            {post.providerInitial}
          </div>
          <div className="text-left">
            <div className="flex items-center gap-1.5">
              <span className="font-black text-sm text-gray-900 dark:text-white leading-tight">
                {post.businessName}
              </span>
              {post.verified && (
                <span title="Ghana Card Verified ID" className="inline-flex">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
              <span className="text-[#0284C7] dark:text-sky-400 font-semibold">{post.categoryLabel}</span>
              {locationLabel && (
                <>
                  <span className="text-gray-300 dark:text-gray-600">·</span>
                  <MapPin className="w-2.5 h-2.5" />
                  <span>{locationLabel}</span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Follow + More menu */}
        <div className="flex items-center gap-1.5 relative">
          {!isOwnPost && onToggleFollow && (
            <button
              onClick={() => {
                if (!profile?.id) {
                  notify('Sign In Required', 'Please sign in or sign up to follow providers');
                  navigate('/auth/login', { state: { returnTo: '/feed' } });
                  return;
                }
                onToggleFollow(post.providerId);
              }}
              title={following ? 'Following' : 'Follow'}
              aria-label={following ? 'Following' : 'Follow'}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition active:scale-95 ${
                following
                  ? 'bg-sky-50/80 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 border border-sky-200/60 dark:border-sky-800'
                  : 'bg-white/80 dark:bg-gray-800/80 backdrop-blur-md border border-white/60 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-sky-50 hover:text-[#0284C7]'
              }`}
            >
              {following ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:bg-white/60 dark:hover:bg-gray-800 transition"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: -4 }}
                transition={{ duration: 0.12 }}
                className="absolute right-0 top-9 bg-white/90 dark:bg-gray-800/90 backdrop-blur-2xl border border-white/60 dark:border-gray-700 rounded-2xl shadow-xl py-1 z-30 min-w-[155px]"
                onMouseLeave={() => setMenuOpen(false)}
              >
                <button
                  onClick={() => { navigate(`/provider/${post.providerId}`); setMenuOpen(false); }}
                  className="flex items-center gap-2 px-4 py-2.5 w-full text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50/80 dark:hover:bg-gray-700"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View Profile
                </button>
                <button
                  onClick={() => { handleShare(); setMenuOpen(false); }}
                  className="flex items-center gap-2 px-4 py-2.5 w-full text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50/80 dark:hover:bg-gray-700"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share Post
                </button>
                {isOwnPost && (
                  <>
                    <button
                      onClick={() => { setEditingLocation(true); setMenuOpen(false); }}
                      className="flex items-center gap-2 px-4 py-2.5 w-full text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50/80 dark:hover:bg-gray-700"
                    >
                      <MapPin className="w-3.5 h-3.5" /> Edit Location
                    </button>
                    <button
                      onClick={handleDelete}
                      className="flex items-center gap-2 px-4 py-2.5 w-full text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50/80 dark:hover:bg-red-900/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Post
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Media (Instagram Standard 4:5 mobile / square desktop) ────── */}
      <div
        className="relative bg-gray-100/50 dark:bg-gray-800/50 overflow-hidden w-full aspect-[4/5] sm:aspect-square"
      >
        {post.mediaType === 'video' ? (
          <video
            src={post.mediaUrls[0]}
            className="w-full h-full object-cover"
            controls
            playsInline
            preload="metadata"
          />
        ) : (
          <>
            <img
              src={post.mediaUrls[currentMedia]}
              alt={post.caption}
              className="w-full h-full object-cover"
              loading="lazy"
            />
            {/* Multi-image nav */}
            {post.mediaUrls.length > 1 && (
              <>
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                  {post.mediaUrls.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setCurrentMedia(i)}
                      className={`rounded-full transition-all ${i === currentMedia ? 'w-5 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/50'}`}
                    />
                  ))}
                </div>
                {currentMedia > 0 && (
                  <button
                    onClick={() => setCurrentMedia((p) => p - 1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/30 backdrop-blur-sm rounded-full text-white flex items-center justify-center text-lg z-10"
                  >‹</button>
                )}
                {currentMedia < post.mediaUrls.length - 1 && (
                  <button
                    onClick={() => setCurrentMedia((p) => p + 1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/30 backdrop-blur-sm rounded-full text-white flex items-center justify-center text-lg z-10"
                  >›</button>
                )}
              </>
            )}
          </>
        )}
        {post.mediaType === 'video' && (
          <span className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 bg-black/50 backdrop-blur-sm rounded-full text-[9px] text-white font-bold z-10">
            <Play className="w-2.5 h-2.5 fill-white" /> VIDEO
          </span>
        )}
      </div>

      {/* ── Action bar ────────────────────────────────────────────────── */}
      <div className="px-4 pt-3.5 pb-3 bg-white/40 dark:bg-gray-900/40 backdrop-blur-md">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-4">
            {/* Like */}
            <motion.button
              whileTap={{ scale: 0.72 }}
              onClick={handleLike}
              className="flex items-center gap-1.5"
            >
              <Heart
                className={`w-5 h-5 transition-colors ${liked ? 'fill-rose-500 text-rose-500' : 'text-gray-500 hover:text-rose-400'}`}
              />
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300 tabular-nums">{likesCount}</span>
            </motion.button>

            {/* Comment */}
            <button
              onClick={handleOpenComments}
              className="flex items-center gap-1.5 text-gray-500 hover:text-[#38BDF8] transition-colors"
            >
              <MessageCircle className="w-5 h-5" />
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300 tabular-nums">{post.commentsCount}</span>
            </button>

            {/* Share */}
            <button
              onClick={handleShare}
              className="text-gray-500 hover:text-[#38BDF8] transition-colors"
            >
              <Share2 className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Save */}
            <motion.button whileTap={{ scale: 0.75 }} onClick={handleToggleSave}>
              <Bookmark
                className={`w-5 h-5 transition-colors ${saved ? 'fill-amber-400 text-amber-400' : 'text-gray-400 hover:text-amber-400'}`}
              />
            </motion.button>

            {/* Direct Book / Chat CTA */}
            <button
              onClick={() => {
                const targetName = post.businessName || post.providerName || 'Service Provider';
                if (!profile?.id) {
                  notify('Sign In Required', 'Please sign in or sign up to book or chat with this fixer');
                  navigate('/auth/login', {
                    state: {
                      returnTo: '/messages',
                      messageState: {
                        recipientId: post.providerId,
                        recipientName: targetName,
                        jobTitle: `${post.categoryLabel || 'Service'} Inquiry`,
                      },
                      notice: 'Please sign in or create an account to book and chat with this provider.',
                    },
                  });
                  return;
                }
                navigate('/messages', {
                  state: {
                    recipientId: post.providerId,
                    recipientName: targetName,
                    jobTitle: `${post.categoryLabel || 'Service'} Inquiry`,
                  },
                });
              }}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-[11px] font-black shadow-sm shadow-sky-200/50 transition active:scale-95"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Book / Chat
            </button>
          </div>
        </div>

        {/* Inline Location Editor (for post owner) */}
        {editingLocation && (
          <form onSubmit={handleSaveLocation} className="mb-2 flex items-center gap-2">
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="Enter city..."
              className="flex-1 px-3 py-1.5 rounded-xl border border-sky-200/70 dark:border-gray-700 bg-white/70 dark:bg-gray-800/70 backdrop-blur-md text-xs text-gray-900 dark:text-white"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-[#38BDF8] text-white text-xs font-bold"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditingLocation(false)}
              className="px-2 py-1.5 text-xs text-gray-400"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Caption */}
        {post.caption && (
          <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed mb-1">
            <span className="font-black text-gray-900 dark:text-white">{post.businessName}</span>{' '}
            {post.caption}
          </p>
        )}
        <p className="text-[10px] text-gray-400 dark:text-gray-500">{post.timeAgo}</p>
      </div>

      {/* ── Share Modal ───────────────────────────────────────────────── */}
      <SharePostModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        post={post}
      />

      {/* ── Instagram-Style Comments Modal ────────────────────────────── */}
      <CommentsModal
        isOpen={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        post={post}
        currentUserId={currentUserId}
      />
    </article>
  );
}
