import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { useState, useEffect, useRef } from 'react';
import { ThemeProvider } from './contexts/ThemeContext';
import { useUiStore } from './store/uiStore';
import { InAppToast } from './components/ui/InAppToast';
import { NotificationBridge } from './components/notifications/NotificationBridge';
import { PushNotificationBanner } from './components/notifications/PushNotificationBanner';
import { SeoManager } from './components/seo/SeoManager';

// Auth & Splash
import SplashScreen from './pages/SplashScreen';
import WelcomeScreen from './pages/auth/WelcomeScreen';
import LoginScreen from './pages/auth/LoginScreen';
import SignupScreen from './pages/auth/SignupScreen';

// Onboarding
import SeekerOnboarding from './pages/onboarding/SeekerOnboarding';
import ProviderOnboarding from './pages/onboarding/ProviderOnboarding';

// App Shell / Navigation
import { AppHeader } from './components/navigation/AppHeader';
import { BottomNav } from './components/navigation/BottomNav';
import { PostRequestModal } from './components/modals/PostRequestModal';

// Screens
import TermsScreen from './pages/legal/TermsScreen';
import SeekerHomeScreen from './pages/home/SeekerHomeScreen';
import ProviderHomeScreen from './pages/home/ProviderHomeScreen';
import FeedScreen from './pages/feed/FeedScreen';
import SearchScreen from './pages/search/SearchScreen';
import BookingsScreen from './pages/bookings/BookingsScreen';
import MessagesScreen from './pages/messages/MessagesScreen';
import ProfileScreen from './pages/profile/ProfileScreen';
import ProviderProfileScreen from './pages/provider/ProviderProfileScreen';
import AdminDashboardScreen from './pages/admin/AdminDashboardScreen';

import { useAuthStore } from './store/authStore';

// Protected route wrapper
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, profile, isLoading } = useAuthStore();
  const location = useLocation();
  
  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-sky-200 border-t-[#38BDF8] rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || !profile) {
    return <Navigate to="/auth/login" state={{ returnTo: location.pathname }} replace />;
  }
  return <>{children}</>;
}

const SWIPE_TABS = ['/home', '/feed', '/bookings', '/messages'];

// App shell with WhatsApp-style adaptive header + bottom nav + swipeable tabs
function AppShell({ children }: { children: React.ReactNode }) {
  const [postRequestOpen, setPostRequestOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const inActiveChat = useUiStore((s) => s.inActiveChat);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const isDetailRoute =
    location.pathname.startsWith('/provider/') || location.pathname === '/profile';
  const isFullScreenMobile = isDetailRoute || (location.pathname === '/messages' && inActiveChat);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isFullScreenMobile) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.no-scrollbar, input, textarea, select, [data-no-swipe]')) {
      swipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    if (t) swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || isFullScreenMobile) return;

    const currentIdx = SWIPE_TABS.indexOf(location.pathname);
    if (currentIdx === -1) return;

    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && currentIdx < SWIPE_TABS.length - 1) {
        navigate(SWIPE_TABS[currentIdx + 1]);
      } else if (dx > 0 && currentIdx > 0) {
        navigate(SWIPE_TABS[currentIdx - 1]);
      }
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative min-h-screen bg-gradient-to-br from-sky-50 via-white to-cyan-50/70 dark:from-gray-950 dark:via-gray-950 dark:to-sky-950/30 transition-colors duration-200 overflow-x-clip"
    >
      {/* Subtle animated liquid background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-0">
        <div className="liquid-blob-a absolute -top-24 -left-24 w-72 h-72 rounded-full bg-sky-300/25 dark:bg-sky-500/15 blur-3xl" />
        <div className="liquid-blob-b absolute top-1/3 -right-24 w-80 h-80 rounded-full bg-cyan-300/25 dark:bg-cyan-500/10 blur-3xl" />
        <div className="liquid-blob-a absolute -bottom-24 left-1/4 w-72 h-72 rounded-full bg-blue-200/25 dark:bg-blue-600/10 blur-3xl" />
      </div>

      <div className={`relative z-40 ${isFullScreenMobile ? 'hidden md:block' : ''}`}>
        <AppHeader onOpenPostRequest={() => setPostRequestOpen(true)} />
        {!isFullScreenMobile && <PushNotificationBanner />}
      </div>
      <main className={`relative z-10 ${isFullScreenMobile ? 'md:pt-2' : 'pt-2'}`}>
        {children}
      </main>
      {!isFullScreenMobile && (
        <BottomNav onOpenPostRequest={() => setPostRequestOpen(true)} />
      )}
      <PostRequestModal
        isOpen={postRequestOpen}
        onClose={() => setPostRequestOpen(false)}
      />
    </div>
  );
}

// Home screen router — picks admin vs provider vs seeker
function HomeScreen() {
  const { profile } = useAuthStore();
  const [postRequestOpen, setPostRequestOpen] = useState(false);

  if (profile?.role === 'admin') {
    return <AdminDashboardScreen />;
  }
  if (profile?.role === 'provider') {
    return <ProviderHomeScreen />;
  }
  return (
    <>
      <SeekerHomeScreen onOpenPostRequest={() => setPostRequestOpen(true)} />
      <PostRequestModal
        isOpen={postRequestOpen}
        onClose={() => setPostRequestOpen(false)}
      />
    </>
  );
}

export default function App() {
  const { initializeAuth } = useAuthStore();

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  return (
    <ThemeProvider>
    <BrowserRouter>
      <SeoManager />
      <NotificationBridge />
      <InAppToast />
      <AnimatePresence mode="wait">
        <Routes>
          {/* Splash / Entry */}
          <Route path="/" element={<SplashScreen />} />
          <Route path="/welcome" element={<WelcomeScreen />} />

          {/* Auth */}
          <Route path="/auth/login" element={<LoginScreen />} />
          <Route path="/auth/signup" element={<SignupScreen />} />
          <Route path="/terms" element={<TermsScreen />} />
          <Route path="/terms-and-conditions" element={<TermsScreen />} />

          {/* Onboarding */}
          <Route path="/onboarding/seeker" element={<SeekerOnboarding />} />
          <Route path="/onboarding/provider" element={<ProviderOnboarding />} />

          {/* Protected App Routes */}
          <Route
            path="/home"
            element={
              <ProtectedRoute>
                <AppShell>
                  <HomeScreen />
                </AppShell>
              </ProtectedRoute>
            }
          />
          {/* Feed & Provider Profiles are publicly accessible so shared links work immediately */}
          <Route
            path="/feed"
            element={
              <AppShell>
                <FeedScreen />
              </AppShell>
            }
          />
          <Route
            path="/search"
            element={
              <AppShell>
                <SearchScreen />
              </AppShell>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <AppShell>
                  <BookingsScreen />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <AppShell>
                  <MessagesScreen />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <AppShell>
                  <ProfileScreen />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/provider/:id"
            element={
              <AppShell>
                <ProviderProfileScreen />
              </AppShell>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AdminDashboardScreen />
                </AppShell>
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </BrowserRouter>
    </ThemeProvider>
  );
}
