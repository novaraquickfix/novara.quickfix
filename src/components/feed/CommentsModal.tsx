import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Loader2, Heart, MessageCircle } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import { isSupabaseConfigured, showcaseApi } from '../../lib/supabase';
import type { ShowcasePost, UIComment } from './PostCard';

interface CommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: ShowcasePost;
  currentUserId: string | null;
}

function fmtTime(iso: string) {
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

export function CommentsModal({ isOpen, onClose, post, currentUserId }: CommentsModalProps) {
  const { profile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);

  const [comments, setComments] = useState<UIComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set());

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load comments when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    if (isSupabaseConfigured()) {
      showcaseApi.getComments(post.id).then(({ data }) => {
        if (!active || !data) return;
        setComments(
          (data as any[]).map((c) => ({
            id: c.id,
            userName: c.user?.full_name?.split(' ')[0] ?? 'User',
            initial: (c.user?.full_name?.charAt(0) ?? 'U').toUpperCase(),
            text: c.content,
            timeAgo: fmtTime(c.created_at),
          }))
        );
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
    return () => { active = false; };
  }, [isOpen, post.id]);

  // Auto-scroll to bottom when comments change
  useEffect(() => {
    if (listRef.current && comments.length > 0) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [comments]);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 400);
    }
  }, [isOpen]);

  // Lock body scroll while open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const submitComment = useCallback(async () => {
    const text = commentText.trim();
    if (!text || !currentUserId || submitting) return;
    setSubmitting(true);

    const optimistic: UIComment = {
      id: `opt-${Date.now()}`,
      userName: profile?.full_name?.split(' ')[0] ?? 'You',
      initial: (profile?.full_name?.charAt(0) ?? 'Y').toUpperCase(),
      text,
      timeAgo: 'just now',
    };
    setComments((prev) => [...prev, optimistic]);
    setCommentText('');

    if (isSupabaseConfigured()) {
      const { data, error } = await showcaseApi.addComment(post.id, currentUserId, text);
      if (error) {
        setComments((prev) => prev.filter((c) => c.id !== optimistic.id));
        setCommentText(text);
        notify('Error', 'Could not post comment', 'warning');
      } else if (data) {
        setComments((prev) =>
          prev.map((c) => (c.id === optimistic.id ? { ...optimistic, id: (data as any).id } : c))
        );
      }
    }
    setSubmitting(false);
  }, [commentText, currentUserId, submitting, post.id, profile, notify]);

  const toggleLikeComment = (id: string) => {
    setLikedComments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const userInitial = (profile?.full_name?.charAt(0) ?? 'Y').toUpperCase();
  const totalComments = post.commentsCount + Math.max(0, comments.length - post.commentsCount);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop: escapes local stacking context with portal and z-[100] */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-[100]"
          />

          {/* Sheet: z-[105] sits strictly above BottomNav (z-50) */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 36 }}
            className="fixed bottom-0 left-0 right-0 z-[105] flex flex-col bg-white dark:bg-gray-900 rounded-t-3xl"
            style={{ maxHeight: '90dvh', height: '90dvh' }}
          >
            {/* Drag Handle */}
            <div className="flex justify-center pt-3 pb-1 shrink-0">
              <div className="w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-800 shrink-0">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                <h3 className="font-black text-sm text-gray-900 dark:text-white">
                  Comments
                  {totalComments > 0 && (
                    <span className="ml-1.5 text-gray-400 font-semibold text-xs">({totalComments})</span>
                  )}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Post Caption mini-header */}
            <div className="flex items-start gap-3 px-5 py-3 border-b border-gray-50 dark:border-gray-800/60 shrink-0">
              <div
                className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${post.avatarGradient} flex items-center justify-center text-white font-black text-xs shadow-sm shrink-0`}
              >
                {post.providerInitial}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-800 dark:text-gray-200 leading-snug line-clamp-2">
                  <span className="font-black text-gray-900 dark:text-white">{post.businessName} </span>
                  {post.caption || post.categoryLabel}
                </p>
                <p className="text-[10px] text-gray-400 mt-0.5">{post.timeAgo}</p>
              </div>
            </div>

            {/* Comments list */}
            <div
              ref={listRef}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
            >
              {loading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
                </div>
              ) : comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-3">
                  <MessageCircle className="w-10 h-10 text-gray-200 dark:text-gray-700" />
                  <p className="text-sm text-gray-400 dark:text-gray-500 font-medium">No comments yet</p>
                  <p className="text-xs text-gray-300 dark:text-gray-600">Be the first to comment!</p>
                </div>
              ) : (
                comments.map((c) => {
                  const isLiked = likedComments.has(c.id);
                  return (
                    <div key={c.id} className="flex items-start gap-3 group">
                      {/* Avatar */}
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-100 to-sky-200 dark:from-sky-900/40 dark:to-sky-800/30 flex items-center justify-center text-xs font-black text-[#0284C7] dark:text-sky-400 shrink-0">
                        {c.initial}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-800 dark:text-gray-200 leading-snug">
                          <span className="font-black text-gray-900 dark:text-white">{c.userName} </span>
                          {c.text}
                        </p>
                        <div className="flex items-center gap-4 mt-1.5">
                          <span className="text-[10px] text-gray-400 dark:text-gray-500">{c.timeAgo}</span>
                          <button className="text-[10px] font-bold text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition">
                            Reply
                          </button>
                        </div>
                      </div>

                      {/* Comment Like */}
                      <button
                        onClick={() => toggleLikeComment(c.id)}
                        className="flex flex-col items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      >
                        <Heart
                          className={`w-3.5 h-3.5 transition-colors ${
                            isLiked ? 'fill-rose-500 text-rose-500' : 'text-gray-400'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Comment Input (sticky bottom) */}
            <div
              className="shrink-0 flex items-center gap-3 px-4 py-3 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 12px)' }}
            >
              {/* User avatar */}
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center text-white font-black text-xs shrink-0">
                {userInitial}
              </div>

              {/* Input */}
              <input
                ref={inputRef}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && submitComment()}
                placeholder={currentUserId ? 'Add a comment…' : 'Sign in to comment'}
                disabled={!currentUserId || submitting}
                className="flex-1 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white rounded-2xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 focus:border-[#38BDF8] placeholder-gray-400 dark:placeholder-gray-500 disabled:opacity-50 transition"
              />

              {/* Send button */}
              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={submitComment}
                disabled={!commentText.trim() || submitting || !currentUserId}
                className="w-9 h-9 rounded-full bg-[#38BDF8] disabled:bg-gray-200 dark:disabled:bg-gray-700 flex items-center justify-center transition shrink-0 shadow-sm shadow-sky-200/50"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                ) : (
                  <Send className="w-4 h-4 text-white" />
                )}
              </motion.button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
