import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Link2, Share2, ExternalLink, Play, Check,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ShowcasePost } from './PostCard';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import {
  isSupabaseConfigured,
  isValidUuid,
  messagesApi,
  makeConversationId,
  type DbMessageRecord,
} from '../../lib/supabase';

// ─── Authentic Brand SVGs ───────────────────────────────────────────────────

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.455 5.711 1.456h.005c6.554 0 11.89-5.336 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

function InstagramIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
    </svg>
  );
}

function XIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}

function TelegramIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.458c.538-.196 1.006.128.832.941z" />
    </svg>
  );
}

function LinkedInIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451c.979 0 1.778-.773 1.778-1.729V1.73C24 .774 23.205 0 22.222 0h.003z" />
    </svg>
  );
}

// ─── Interfaces ─────────────────────────────────────────────────────────────

interface SharePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: ShowcasePost;
}

interface QuickContact {
  id: string;
  name: string;
  initial: string;
}

export function SharePostModal({ isOpen, onClose, post }: SharePostModalProps) {
  const navigate = useNavigate();
  const { profile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);
  const [contacts, setContacts] = useState<QuickContact[]>([]);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());

  const shareUrl = `${window.location.origin}/feed?post=${post.id}`;
  const pictureUrl = post.mediaUrls?.[0] || '';
  const shareText = `Check out ${post.businessName} (${post.categoryLabel}) on QuickFix!`;

  // Prevent body scrolling when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Load in-app contacts from previous chats
  useEffect(() => {
    if (!isOpen || !profile?.id || !isSupabaseConfigured() || !isValidUuid(profile.id)) return;
    let active = true;
    (async () => {
      const { data } = await messagesApi.getMessagesForUser(profile.id);
      if (!active || !data) return;
      const otherIds = new Set<string>();
      for (const m of data as DbMessageRecord[]) {
        const parts = m.conversation_id?.split('__') || [];
        const other = parts.find((p) => p !== profile.id);
        if (other && isValidUuid(other)) otherIds.add(other);
      }
      if (otherIds.size === 0) return;
      const { data: profs } = await messagesApi.getProfilesByIds([...otherIds]);
      if (!active || !profs) return;
      setContacts(
        (profs as any[]).slice(0, 8).map((p) => ({
          id: p.id,
          name: p.full_name || 'QuickFix User',
          initial: (p.full_name || 'Q').charAt(0).toUpperCase(),
        }))
      );
    })();
    return () => {
      active = false;
    };
  }, [isOpen, profile?.id]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const el = document.createElement('textarea');
        el.value = shareUrl;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      notify('Link Copied', 'Ready to paste anywhere');
      onClose();
    } catch {
      notify('Share Link', shareUrl, 'info');
    }
  };

  const handleSendInApp = async (contact: QuickContact) => {
    if (!profile?.id || sentIds.has(contact.id)) return;
    setSentIds((prev) => new Set(prev).add(contact.id));
    const convId = makeConversationId(profile.id, contact.id);
    await messagesApi.sendMessage({
      conversation_id: convId,
      sender_id: profile.id,
      message_type: pictureUrl ? 'image' : 'text',
      content: `${shareText}\n${shareUrl}`,
      media_url: pictureUrl || undefined,
    });
    notify('Sent in QuickFix', `Shared with ${contact.name}`);
  };

  const openWhatsApp = () => {
    const message = pictureUrl
      ? `${shareText}\n\n📷 Photo: ${pictureUrl}\n🔗 View Work: ${shareUrl}`
      : `${shareText}\n\n🔗 View Work: ${shareUrl}`;
    const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const openInstagram = async () => {
    if (pictureUrl && typeof navigator !== 'undefined' && 'canShare' in navigator) {
      try {
        const res = await fetch(pictureUrl, { mode: 'cors' });
        if (res.ok) {
          const blob = await res.blob();
          const ext = blob.type.split('/')[1] || 'jpg';
          const file = new File([blob], `quickfix-work.${ext}`, { type: blob.type || 'image/jpeg' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: post.businessName,
              text: `${shareText}\n${shareUrl}`,
              url: shareUrl,
              files: [file],
            });
            onClose();
            return;
          }
        }
      } catch {
        // fallback to standard share
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: post.businessName,
          text: pictureUrl ? `${shareText}\n\n📷 ${pictureUrl}\n${shareUrl}` : `${shareText}\n${shareUrl}`,
          url: shareUrl,
        });
        onClose();
        return;
      } catch {
        // user dismissed
      }
    }
    // Fallback: copy link and notify
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      notify('Link Copied', 'Ready to paste into Instagram story or direct message', 'info');
      window.open('https://instagram.com', '_blank', 'noopener,noreferrer');
      onClose();
    } catch {
      handleCopy();
    }
  };

  const openTwitter = () => {
    const tweetText = pictureUrl ? `${shareText} 📷 ${pictureUrl}` : shareText;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const openFacebook = () => {
    const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const openTelegram = () => {
    const text = pictureUrl
      ? `${shareText}\n\n📷 Photo: ${pictureUrl}`
      : shareText;
    const url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const openLinkedIn = () => {
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleNativeShare = async () => {
    if (pictureUrl && typeof navigator !== 'undefined' && 'canShare' in navigator) {
      try {
        const res = await fetch(pictureUrl, { mode: 'cors' });
        if (res.ok) {
          const blob = await res.blob();
          const ext = blob.type.split('/')[1] || 'jpg';
          const file = new File([blob], `${post.businessName.replace(/[^a-zA-Z0-9]/g, '_')}_work.${ext}`, {
            type: blob.type || 'image/jpeg',
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${post.businessName} on QuickFix`,
              text: `${shareText}\n${shareUrl}`,
              url: shareUrl,
              files: [file],
            });
            onClose();
            return;
          }
        }
      } catch {
        // fallback to standard share
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${post.businessName} on QuickFix`,
          text: pictureUrl ? `${shareText}\n\n📷 Photo: ${pictureUrl}` : shareText,
          url: shareUrl,
        });
        onClose();
      } catch {
        // user cancelled
      }
    } else {
      await handleCopy();
    }
  };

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
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />

          {/* Slide-Up Sheet: z-[105] sits strictly above BottomNav (z-50) */}
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 36 }}
            className="fixed bottom-0 left-0 right-0 z-[105] bg-white dark:bg-gray-900 rounded-t-3xl max-h-[88vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 16px) + 28px)' }}
          >
            {/* Drag Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1.5 rounded-full bg-gray-200 dark:bg-gray-700" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-2.5 border-b border-gray-100 dark:border-gray-800">
              <h3 className="font-black text-sm text-gray-900 dark:text-white">Share Work</h3>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-5">
              {/* Tappable Post Preview Card */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/feed?post=${post.id}`);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-2xl bg-sky-50/70 dark:bg-gray-800/80 border border-sky-100 dark:border-gray-700 text-left hover:bg-sky-50 dark:hover:bg-gray-800 transition shadow-xs"
              >
                <div className="w-14 h-14 rounded-xl overflow-hidden bg-gray-200 dark:bg-gray-700 shrink-0 relative">
                  {post.mediaType === 'video' ? (
                    <div className="w-full h-full bg-gray-900 flex items-center justify-center">
                      <Play className="w-5 h-5 text-white fill-white" />
                    </div>
                  ) : post.mediaUrls[0] ? (
                    <img src={post.mediaUrls[0]} alt="" className="w-full h-full object-cover" />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-black text-gray-900 dark:text-white truncate">{post.businessName}</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-1">
                    {post.caption || post.categoryLabel}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0284C7] dark:text-sky-400 mt-0.5">
                    <ExternalLink className="w-3 h-3" /> Tap to view on QuickFix
                  </span>
                </div>
              </button>

              {/* QuickFix Direct Contacts + WhatsApp Contact Shortcut */}
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 mb-2.5">
                  Send Directly To
                </p>
                <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
                  {/* WhatsApp Contact Direct Shortcut */}
                  <button
                    onClick={openWhatsApp}
                    className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#25D366] text-white flex items-center justify-center shadow-md shadow-[#25D366]/30 group-active:scale-95 transition">
                      <WhatsAppIcon className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold text-gray-700 dark:text-gray-300 text-center leading-tight">
                      WhatsApp
                    </span>
                  </button>

                  {contacts.map((c) => {
                    const isSent = sentIds.has(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() => handleSendInApp(c)}
                        className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
                      >
                        <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white font-black text-base flex items-center justify-center shadow-sm group-active:scale-95 transition">
                          {c.initial}
                          {isSent && (
                            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center border-2 border-white dark:border-gray-900 shadow-xs">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-300 truncate w-full text-center">
                          {isSent ? 'Sent' : c.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Social Platforms Grid with Authentic Logos */}
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 mb-2.5">
                  Share to Socials
                </p>
                <div className="grid grid-cols-6 gap-2">
                  <SocialTile
                    label="WhatsApp"
                    bg="bg-[#25D366] text-white shadow-sm shadow-[#25D366]/30"
                    icon={<WhatsAppIcon className="w-5 h-5" />}
                    onClick={openWhatsApp}
                  />
                  <SocialTile
                    label="Instagram"
                    bg="bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] text-white shadow-sm shadow-pink-500/25"
                    icon={<InstagramIcon className="w-5 h-5" />}
                    onClick={openInstagram}
                  />
                  <SocialTile
                    label="X"
                    bg="bg-black text-white dark:bg-white dark:text-black shadow-sm"
                    icon={<XIcon className="w-4 h-4" />}
                    onClick={openTwitter}
                  />
                  <SocialTile
                    label="Facebook"
                    bg="bg-[#1877F2] text-white shadow-sm shadow-[#1877F2]/30"
                    icon={<FacebookIcon className="w-5 h-5" />}
                    onClick={openFacebook}
                  />
                  <SocialTile
                    label="Telegram"
                    bg="bg-[#24A1DE] text-white shadow-sm shadow-[#24A1DE]/30"
                    icon={<TelegramIcon className="w-5 h-5" />}
                    onClick={openTelegram}
                  />
                  <SocialTile
                    label="LinkedIn"
                    bg="bg-[#0A66C2] text-white shadow-sm shadow-[#0A66C2]/30"
                    icon={<LinkedInIcon className="w-4 h-4" />}
                    onClick={openLinkedIn}
                  />
                </div>
              </div>

              {/* Copy Link & Native Share Actions */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={handleCopy}
                  className="w-full py-3 px-4 rounded-2xl bg-sky-50 dark:bg-gray-800 text-[#0284C7] dark:text-sky-400 border border-sky-100 dark:border-gray-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-sky-100 dark:hover:bg-gray-700 transition active:scale-98"
                >
                  <Link2 className="w-4 h-4" /> Copy Post Link
                </button>

                {typeof navigator !== 'undefined' && 'share' in navigator && (
                  <button
                    onClick={handleNativeShare}
                    className="w-full py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center justify-center gap-2 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
                  >
                    <Share2 className="w-3.5 h-3.5" /> More Sharing Options…
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}

function SocialTile({
  label,
  bg,
  icon,
  onClick,
}: {
  label: string;
  bg: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 group">
      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center group-active:scale-95 transition ${bg}`}>
        {icon}
      </div>
      <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-400 truncate w-full text-center">
        {label}
      </span>
    </button>
  );
}
