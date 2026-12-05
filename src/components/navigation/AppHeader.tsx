import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Wrench, Bell, PlusCircle, LogOut, Globe, MessageSquare, Shield, ChevronDown, MoreHorizontal, Settings, Search } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import {
  supabase,
  isSupabaseConfigured,
  isValidUuid,
  escrowApi,
  messagesApi,
  type DbMessageRecord,
} from '../../lib/supabase';
import { getBookingMessagePreview } from '../../lib/bookingChat';
import type { EscrowTransaction } from '../../types/escrow';

interface AppHeaderProps {
  onOpenPostRequest?: () => void;
}

const DESKTOP_NAV = (isProvider: boolean, isAdmin: boolean) =>
  isAdmin
    ? [
        { label: 'Admin Portal', path: '/admin' },
        { label: 'Showcase',     path: '/feed' },
        { label: 'Find Fixers',  path: '/search' },
        { label: 'Escrows',      path: '/bookings' },
        { label: 'Messages',     path: '/messages' },
      ]
    : [
        { label: 'Dashboard',              path: '/home' },
        { label: 'Showcase',               path: '/feed' },
        { label: isProvider ? 'Browse Jobs' : 'Find Fixers', path: '/search' },
        { label: isProvider ? 'Client Jobs' : 'My Bookings', path: '/bookings' },
        { label: 'Messages',              path: '/messages' },
      ];

export function AppHeader({ onOpenPostRequest }: AppHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, logout } = useAuthStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    { id: string; title: string; sub: string; route: string; kind: 'msg' | 'escrow' }[]
  >([]);
  const [hasUnread, setHasUnread] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  const isAdmin = profile?.role === 'admin';
  const isProvider = profile?.role === 'provider';
  const isShowcase = location.pathname === '/feed';
  const firstName = profile?.full_name?.split(' ')[0] || 'User';
  const initial = profile?.full_name?.charAt(0)?.toUpperCase() || 'U';
  const currency = profile?.currency || 'GHS';
  const navLinks = DESKTOP_NAV(isProvider, isAdmin);

  useEffect(() => {
    const uid = profile?.id;
    if (!uid || !isSupabaseConfigured() || !isValidUuid(uid)) return;

    async function fetchNotifs() {
      const [msgRes, escRes] = await Promise.all([
        messagesApi.getMessagesForUser(uid!),
        escrowApi.getMyEscrows(uid!),
      ]);
      const items: { id: string; title: string; sub: string; route: string; kind: 'msg' | 'escrow'; ts: number }[] = [];

      const msgs = ((msgRes.data || []) as DbMessageRecord[]).filter((m) => m.sender_id !== uid);
      for (const m of msgs.slice(-5).reverse()) {
        const preview = getBookingMessagePreview(m.content);
        const isBookingEvent = preview !== (m.content || '');
        items.push({
          id: `m-${m.id}`,
          title: isBookingEvent
            ? 'Booking & Escrow Update'
            : m.message_type === 'system'
              ? 'Escrow / Activity Update'
              : 'New Message',
          sub: preview || 'Sent a message',
          route: '/messages',
          kind: isBookingEvent ? 'escrow' : 'msg',
          ts: new Date(m.created_at).getTime(),
        });
      }

      for (const esc of ((escRes.data || []) as EscrowTransaction[]).slice(0, 5)) {
        items.push({
          id: `e-${esc.id}-${esc.status}`,
          title: esc.job_title || 'Escrow Booking',
          sub: `Status: ${esc.status.replace(/_/g, ' ')}`,
          route: '/bookings',
          kind: 'escrow',
          ts: new Date(esc.updated_at || esc.created_at).getTime(),
        });
      }

      items.sort((a, b) => b.ts - a.ts);
      setNotifications(items.slice(0, 8));
      setHasUnread(items.length > 0);
    }

    fetchNotifs();

    const channel = supabase
      .channel(`header-notifs-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as DbMessageRecord;
        if (m.conversation_id?.includes(uid) && m.sender_id !== uid) {
          fetchNotifs();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'escrow_transactions' }, () => {
        fetchNotifs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <>
    {/* ── Mobile Floating Horizontal 3-Dots Menu (liquid spring slide left <-> right on Showcase) ── */}
    <motion.div
      ref={mobileMenuRef}
      initial={false}
      animate={{
        left: isShowcase ? 'calc(100vw - 3.25rem)' : '0.75rem',
      }}
      transition={{
        type: 'spring',
        stiffness: 260,
        damping: 22,
        mass: 0.85,
      }}
      className="md:hidden fixed top-3 z-50"
    >
      <motion.button
        whileTap={{ scale: 0.9 }}
        animate={{ scaleX: isShowcase ? [1, 1.22, 1] : [1, 1.22, 1] }}
        transition={{ duration: 0.38, ease: 'easeInOut' }}
        onClick={() => {
          setMobileMenuOpen((v) => !v);
          setHasUnread(false);
        }}
        aria-label="More options"
        className="relative w-10 h-8 rounded-full bg-white/25 dark:bg-white/10 backdrop-blur-xl border border-white/50 dark:border-white/15 shadow-[0_4px_20px_rgba(56,189,248,0.16)] flex items-center justify-center text-gray-800 dark:text-gray-100"
      >
        <MoreHorizontal className="w-6 h-6" />
        {hasUnread && (
          <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-[#38BDF8] border border-white dark:border-gray-900" />
        )}
      </motion.button>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -6 }}
            transition={{ duration: 0.14 }}
            className={`absolute ${isShowcase ? 'right-0' : 'left-0'} mt-2 w-60 bg-white dark:bg-gray-900 border border-sky-100 dark:border-gray-800 rounded-2xl shadow-xl overflow-hidden`}
          >
            {profile ? (
              <>
                <div className="px-4 py-3 border-b border-sky-50 dark:border-gray-800 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-gray-900 dark:text-white truncate">{profile?.full_name || firstName}</p>
                    <p className="text-[10px] text-gray-400 uppercase font-bold">{currency} · {isAdmin ? 'Admin' : isProvider ? 'Provider' : 'Seeker'}</p>
                  </div>
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center text-white text-xs font-black shrink-0">
                    {initial}
                  </div>
                </div>

                <div className="py-1">
                  {isAdmin && (
                    <button
                      onClick={() => { setMobileMenuOpen(false); navigate('/admin'); }}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-black text-[#0284C7] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-gray-800 text-left"
                    >
                      <Shield className="w-4 h-4 text-[#38BDF8]" /> Admin Portal
                    </button>
                  )}
                  <button
                    onClick={() => { setMobileMenuOpen(false); navigate('/profile'); }}
                    className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-sky-50 dark:hover:bg-gray-800 text-left"
                  >
                    <Settings className="w-4 h-4 text-[#38BDF8]" /> Settings
                  </button>

                  <button
                    onClick={() => { setMobileMenuOpen(false); navigate('/search'); }}
                    className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-sky-50 dark:hover:bg-gray-800 text-left"
                  >
                    <Search className="w-4 h-4 text-[#38BDF8]" /> {isProvider ? 'Browse Jobs' : 'Find Fixers'}
                  </button>

                  {!isProvider && onOpenPostRequest && (
                    <button
                      onClick={() => { setMobileMenuOpen(false); onOpenPostRequest(); }}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-gray-800 text-left"
                    >
                      <PlusCircle className="w-4 h-4" /> Post a Request
                    </button>
                  )}

                  {notifications.length > 0 && (
                    <div className="border-t border-sky-50 dark:border-gray-800 mt-1 pt-1">
                      <p className="px-4 py-1 text-[10px] font-black uppercase tracking-wider text-gray-400">
                        Recent ({notifications.length})
                      </p>
                      {notifications.slice(0, 3).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => { setMobileMenuOpen(false); navigate(n.route); }}
                          className="w-full px-4 py-2 flex items-center gap-2 text-left hover:bg-sky-50 dark:hover:bg-gray-800"
                        >
                          {n.kind === 'escrow' ? (
                            <Shield className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                          ) : (
                            <MessageSquare className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                          )}
                          <span className="text-[11px] text-gray-600 dark:text-gray-300 truncate">{n.sub}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="border-t border-sky-50 dark:border-gray-800 mt-1 pt-1">
                    <button
                      onClick={() => { setMobileMenuOpen(false); logout(); navigate('/welcome'); }}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 text-left"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-sky-50 dark:border-gray-800">
                  <p className="text-xs font-black text-gray-900 dark:text-white">QuickFix Showcase</p>
                  <p className="text-[10px] text-gray-400">Explore top artisans & verified work</p>
                </div>
                <div className="py-1">
                  <button
                    onClick={() => { setMobileMenuOpen(false); navigate('/auth/login'); }}
                    className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-gray-800 text-left"
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => { setMobileMenuOpen(false); navigate('/auth/signup'); }}
                    className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-sky-50 dark:hover:bg-gray-800 text-left"
                  >
                    Create an Account
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>

    {/* ── Desktop Header (hidden on mobile) ── */}
    <header className="hidden md:block sticky top-0 z-40 w-full bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-sky-100 dark:border-gray-800 shadow-sm shadow-sky-50 dark:shadow-gray-900/30 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">

        {/* ── Brand Logo ──────────────────────────────────────────── */}
        <Link to="/feed" className="flex items-center gap-2.5 shrink-0 group">
          <motion.div
            whileHover={{ rotate: -8, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20 }}
            className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center shadow-md shadow-sky-200"
          >
            <Wrench className="w-4.5 h-4.5 text-white" />
          </motion.div>
          <div className="flex flex-col leading-none">
            <span className="font-black text-lg tracking-tight text-gray-900 dark:text-white">
              QUICK<span className="text-[#38BDF8]">FIX</span>
            </span>
            <span className="hidden sm:block text-[9px] font-bold uppercase tracking-widest text-[#0284C7] dark:text-sky-400 mt-0.5">
              {isAdmin ? 'Admin Control' : isProvider ? 'Provider Hub' : 'Service Marketplace'}
            </span>
          </div>
        </Link>

        {/* ── Desktop Nav Links (md+) ──────────────────────────────── */}
        <nav className="hidden md:flex items-center gap-1 flex-1 justify-center">
          {navLinks.map((link) => {
            const isActive = location.pathname === link.path;
            return (
              <Link
                key={link.path}
                to={link.path}
                className={`relative px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
                  isActive
                    ? 'text-[#0284C7] dark:text-sky-400'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-sky-50/70 dark:hover:bg-gray-800/70'
                }`}
              >
                {link.label}
                {/* Animated underline pill */}
                {isActive && (
                  <motion.div
                    layoutId="header-nav-pill"
                    className="absolute inset-0 rounded-xl bg-sky-50 dark:bg-sky-900/30 -z-10"
                    transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                  />
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-[#38BDF8]" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* ── Right Action Bar ─────────────────────────────────────── */}
        <div className="flex items-center gap-1.5 shrink-0">

          {/* Post Request CTA — seeker only, desktop only */}
          {!isProvider && onOpenPostRequest && (
            <button
              onClick={onOpenPostRequest}
              className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] hover:from-[#0EA5E9] hover:to-[#0284C7] text-white text-xs font-bold shadow-md shadow-sky-200/60 transition-all"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Post Request
            </button>
          )}

          {/* Currency / Region chip */}
          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 text-[11px] font-bold text-[#0369A1] dark:text-sky-400 cursor-default select-none">
            <Globe className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{currency}</span>
          </div>

          {/* Notification bell */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                setHasUnread(false);
              }}
              title="Notifications"
              className="relative w-9 h-9 rounded-2xl bg-sky-50 dark:bg-gray-800 border border-sky-100 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-[#38BDF8] hover:bg-sky-100 dark:hover:bg-gray-700 transition"
            >
              <Bell className="w-4 h-4" />
              {hasUnread && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#38BDF8] border-2 border-white dark:border-gray-800" />
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-72 sm:w-80 bg-white dark:bg-gray-900 border border-sky-100 dark:border-gray-800 rounded-2xl shadow-xl z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-sky-50 dark:border-gray-800 flex items-center justify-between">
                    <span className="text-xs font-black text-gray-900 dark:text-white">Notifications</span>
                    <span className="text-[10px] font-bold text-[#0284C7] dark:text-sky-400">
                      {notifications.length} recent
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-sky-50 dark:divide-gray-800">
                    {notifications.length === 0 ? (
                      <div className="py-8 px-4 text-center">
                        <Bell className="w-6 h-6 text-gray-300 dark:text-gray-600 mx-auto mb-1.5" />
                        <p className="text-xs text-gray-400">You're all caught up!</p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(n.route);
                          }}
                          className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-sky-50/50 dark:hover:bg-gray-800/60 transition"
                        >
                          <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                            {n.kind === 'escrow' ? (
                              <Shield className="w-4 h-4" />
                            ) : (
                              <MessageSquare className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{n.title}</p>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{n.sub}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Avatar + first name OR Sign In / Sign Up */}
          {profile ? (
            <>
              <Link
                to="/profile"
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-2xl hover:bg-sky-50 dark:hover:bg-gray-800 transition group"
              >
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center text-white text-xs font-black shadow-sm">
                  {initial}
                </div>
                <span className="hidden xl:block text-xs font-bold text-gray-800 dark:text-gray-200 max-w-[80px] truncate">
                  {firstName}
                </span>
                <ChevronDown className="hidden xl:block w-3 h-3 text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-300 transition" />
              </Link>

              {/* Logout */}
              <button
                onClick={() => { logout(); navigate('/welcome'); }}
                title="Sign Out"
                className="hidden sm:flex w-9 h-9 rounded-2xl items-center justify-center text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/auth/login"
                className="text-xs font-bold text-gray-700 dark:text-gray-200 hover:text-[#0284C7] px-3.5 py-2 rounded-2xl bg-sky-50 dark:bg-gray-800 border border-sky-200 dark:border-gray-700 hover:bg-sky-100 transition"
              >
                Sign In
              </Link>
              <Link
                to="/auth/signup"
                className="text-xs font-bold text-white px-4 py-2 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] shadow-md shadow-sky-200 transition"
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>

      </div>
    </header>
    </>
  );
}
