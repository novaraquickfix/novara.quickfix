import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, ClipboardList, MessageSquare, Plus, Sparkles, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'password', 'number', 'tel', 'url', '']);

interface BottomNavProps {
  onOpenPostRequest?: () => void;
}

type NavItem = {
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  path: string;
  badge?: boolean;
};

export function BottomNav({ onOpenPostRequest }: BottomNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const notify = useUiStore((s) => s.notify);
  const { profile } = useAuthStore();
  const isAdmin = profile?.role === 'admin';
  const isProvider = profile?.role === 'provider';
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const isTextElement = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return true;
      if (el.tagName === 'INPUT') {
        const type = ((el as HTMLInputElement).type || '').toLowerCase();
        return TEXT_INPUT_TYPES.has(type);
      }
      return false;
    };

    const checkViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return false;
      return window.innerHeight - vv.height > 140;
    };

    const onFocusIn = (e: FocusEvent) => {
      if (blurTimer) clearTimeout(blurTimer);
      if (isTextElement(e.target)) setKeyboardOpen(true);
    };

    const onFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!isTextElement(document.activeElement) && !checkViewport()) {
          setKeyboardOpen(false);
        }
      }, 100);
    };

    const onResize = () => {
      if (checkViewport()) setKeyboardOpen(true);
      else if (!isTextElement(document.activeElement)) setKeyboardOpen(false);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', onResize);

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, []);

  if (keyboardOpen) return null;

  // Admin: 4 even tabs — Admin, Showcase, Escrows, Messages
  const adminTabs: NavItem[] = [
    { label: 'Admin',    icon: ShieldCheck,   path: '/admin' },
    { label: 'Showcase', icon: Sparkles,      path: '/feed' },
    { label: 'Escrows',  icon: ClipboardList, path: '/bookings' },
    { label: 'Messages', icon: MessageSquare, path: '/messages', badge: true },
  ];

  // Provider: 4 even tabs — Home, Showcase, Jobs, Messages
  const providerTabs: NavItem[] = [
    { label: 'Home',     icon: Home,          path: '/home' },
    { label: 'Showcase', icon: Sparkles,      path: '/feed' },
    { label: 'Jobs',     icon: ClipboardList, path: '/bookings' },
    { label: 'Messages', icon: MessageSquare, path: '/messages', badge: true },
  ];

  // Seeker: 2 tabs — FAB — 2 tabs (5 slots total, perfectly balanced)
  // Left: Home, Showcase | FAB | Right: Bookings, Messages
  const seekerLeft: NavItem[] = [
    { label: 'Home',     icon: Home,     path: '/home' },
    { label: 'Showcase', icon: Sparkles, path: '/feed' },
  ];
  const seekerRight: NavItem[] = [
    { label: 'Bookings', icon: ClipboardList, path: '/bookings' },
    { label: 'Messages', icon: MessageSquare, path: '/messages', badge: true },
  ];

  return (
    <div
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/96 dark:bg-gray-900/96 backdrop-blur-xl border-t border-gray-100 dark:border-gray-800 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.3)] transition-colors duration-200"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 8px)' }}
    >
      <div className="flex items-center h-[62px] px-1 max-w-sm mx-auto">

        {isAdmin ? (
          adminTabs.map((tab) => (
            <Tab key={tab.path} tab={tab} active={location.pathname === tab.path || (tab.path === '/admin' && location.pathname === '/home')} />
          ))
        ) : isProvider ? (
          /* ── Provider: 4 equal tabs ──────────────────────────── */
          providerTabs.map((tab) => (
            <Tab key={tab.path} tab={tab} active={location.pathname === tab.path} />
          ))
        ) : (
          /* ── Seeker: left tabs | FAB | right tabs ────────────── */
          <>
            {seekerLeft.map((tab) => (
              <Tab key={tab.path} tab={tab} active={location.pathname === tab.path} />
            ))}

            {/* Centre FAB */}
            <div className="flex flex-col items-center justify-center flex-shrink-0 px-2">
              <button
                onClick={() => {
                  if (!profile) {
                    notify('Sign In Required', 'Please sign in or sign up to post a service request');
                    navigate('/auth/login', { state: { returnTo: '/feed' } });
                    return;
                  }
                  onOpenPostRequest?.();
                }}
                aria-label="Post a service request"
              >
                <motion.div
                  whileTap={{ scale: 0.88 }}
                  className="w-13 h-13 w-[52px] h-[52px] rounded-full bg-[#38BDF8] shadow-lg shadow-sky-300/50 flex items-center justify-center -mt-6 ring-4 ring-white"
                >
                  <Plus className="w-6 h-6 text-white stroke-[2.5]" />
                </motion.div>
                <span className="text-[9px] font-black text-[#0284C7] tracking-wide mt-0.5 block text-center">
                  POST
                </span>
              </button>
            </div>

            {seekerRight.map((tab) => (
              <Tab key={tab.path} tab={tab} active={location.pathname === tab.path} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

/* ─── Single Tab ──────────────────────────────────────────────────────────── */
function Tab({
  tab,
  active,
}: {
  tab: NavItem;
  active: boolean;
}) {
  const Icon = tab.icon;

  return (
    <Link
      to={tab.path}
      className="flex flex-col items-center justify-center flex-1 h-full pt-1 relative group"
    >
      {/* Active top bar */}
      {active && (
        <motion.div
          layoutId="nav-bar"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[3px] rounded-full bg-[#38BDF8]"
          transition={{ type: 'spring', stiffness: 500, damping: 36 }}
        />
      )}

      {/* Icon container */}
      <div
        className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-colors relative ${
          active ? 'bg-sky-50 dark:bg-sky-900/30' : 'group-hover:bg-gray-50 dark:group-hover:bg-gray-800'
        }`}
      >
        <Icon
          className={`w-[19px] h-[19px] transition-colors ${
            active ? 'text-[#38BDF8]' : 'text-gray-400 dark:text-gray-500 group-hover:text-gray-500 dark:group-hover:text-gray-400'
          }`}
          style={{ strokeWidth: active ? 2.5 : 1.8 }}
        />
        {/* Unread dot on Messages */}
        {tab.badge && !active && (
          <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#38BDF8] border border-white dark:border-gray-900" />
        )}
      </div>

      {/* Label */}
      <span
        className={`text-[9.5px] leading-none mt-0.5 font-bold tracking-wide transition-colors ${
          active ? 'text-[#0284C7] dark:text-sky-400' : 'text-gray-400 dark:text-gray-500 group-hover:text-gray-500 dark:group-hover:text-gray-400'
        }`}
      >
        {tab.label}
      </span>
    </Link>
  );
}
