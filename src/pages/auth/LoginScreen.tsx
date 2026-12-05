import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Wrench, Mail, Lock, Eye, EyeOff, ShieldCheck,
  User, Briefcase, Star, Sparkles, CheckCircle,
  WifiOff, AlertTriangle, KeyRound, Clock, ServerCrash
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { Button } from '../../components/ui/Button';
import { useAuthStore, saveOAuthIntent } from '../../store/authStore';
import { supabase, isSupabaseConfigured, api } from '../../lib/supabase';

// ─── Google SVG Icon ───────────────────────────────────────────────────────────
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

// ─── Error Parsing ─────────────────────────────────────────────────────────────
interface AuthErrorInfo {
  type: 'password' | 'offline' | 'unconfirmed' | 'rate_limit' | 'server' | 'generic';
  title: string;
  message: string;
  action?: 'resend';
}

function parseAuthError(err: any): AuthErrorInfo {
  if (!navigator.onLine || err?.message?.includes('Failed to fetch') || err?.message?.includes('NetworkError')) {
    return { type: 'offline', title: 'Offline / Network Error', message: 'Unable to reach the server. Check your internet connection or verify your Supabase URL in .env.' };
  }
  const msg = (err?.message || String(err || '')).toLowerCase();
  if (msg.includes('invalid api key') || msg.includes('api key')) {
    return {
      type: 'generic',
      title: 'Invalid Supabase API Key (401)',
      message: 'The VITE_SUPABASE_ANON_KEY in your .env does not match your project URL (project ref mismatch). Please open your Supabase Dashboard -> Project Settings -> API to copy the correct Anon Public Key and Project URL.',
    };
  }
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return { type: 'password', title: 'Incorrect Email or Password', message: 'The email or password you entered is incorrect. Please try again.', action: undefined };
  }
  if (msg.includes('email not confirmed')) {
    return { type: 'unconfirmed', title: 'Email Not Verified', message: 'Please check your inbox for a confirmation link before signing in.', action: 'resend' };
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return { type: 'rate_limit', title: 'Too Many Attempts', message: 'Please wait 60 seconds before trying again.' };
  }
  if (msg.includes('500') || msg.includes('database error')) {
    return { type: 'server', title: 'Database Server Error (500)', message: 'A database trigger is blocking signin. Run the trigger repair script in your Supabase SQL editor.' };
  }
  return { type: 'generic', title: 'Sign In Failed', message: err?.message || 'An error occurred. Please try again.' };
}

// ─── Component ─────────────────────────────────────────────────────────────────
export default function LoginScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const explicitReturnTo = (location.state as any)?.returnTo as string | undefined;
  const returnTo = explicitReturnTo || '/feed';
  const messageState = (location.state as any)?.messageState;
  const loginNotice = (location.state as any)?.notice;
  const { setProfile, setUser, setSession, isBackendConnected } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);
  const [infoNotice, setInfoNotice] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const on = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // ─── Google OAuth ─────────────────────────────────────────────────────────────
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (!isSupabaseConfigured()) {
      setAuthError({ type: 'generic', title: 'Supabase Not Configured', message: 'Add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the .env file first.' });
      return;
    }
    setOauthLoading(true);
    saveOAuthIntent({ messageState });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${explicitReturnTo || '/feed'}`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      setAuthError(parseAuthError(error));
      setOauthLoading(false);
    }
    // On success, Supabase redirects the page — no further code needed
  };

  // ─── Email Login ──────────────────────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setInfoNotice('');
    if (!email || !password) {
      setAuthError({ type: 'generic', title: 'Missing Fields', message: 'Please provide your email and password.' });
      return;
    }
    if (!navigator.onLine) {
      setAuthError({ type: 'offline', title: 'You Are Offline', message: 'No internet connection detected.' });
      return;
    }
    setLoading(true);
    try {
      if (isSupabaseConfigured()) {
        const { data, error: authErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authErr) { setAuthError(parseAuthError(authErr)); setLoading(false); return; }
        if (data.user) {
          setUser(data.user);
          setSession(data.session);
          const profileData = await api.getProfile(data.user.id);
          if (profileData) {
            const provData =
              profileData.role === 'provider'
                ? await api.getProviderProfile(data.user.id)
                : null;
            setProfile({
              id: profileData.id,
              email: profileData.email,
              full_name: profileData.full_name,
              avatar_url: profileData.avatar_url || null,
              phone: profileData.phone || null,
              phone_verified: profileData.phone_verified ?? provData?.phone_verified ?? false,
              ghana_card_number: provData?.ghana_card_number || null,
              ghana_card_image_url: provData?.ghana_card_image_url || null,
              id_verified: provData?.id_verified ?? false,
              verification_status: provData?.verification_status || 'unverified',
              role: profileData.role,
              country: profileData.country || 'Ghana',
              city: profileData.city || null,
              currency: profileData.currency || 'GHS',
              language: profileData.language || 'en',
              onboarding_complete: profileData.onboarding_complete,
            });
            setLoading(false);
            const dest =
              !explicitReturnTo && profileData.role === 'admin'
                ? '/admin'
                : !explicitReturnTo && profileData.role === 'provider' && !profileData.onboarding_complete
                  ? '/onboarding/provider'
                  : returnTo;
            navigate(dest, { state: messageState, replace: true });
            return;
          } else {
            const metaRole = (data.user.user_metadata?.role as 'seeker' | 'provider' | 'admin') || 'seeker';
            setProfile({ id: data.user.id, email: data.user.email || email, full_name: data.user.user_metadata?.full_name || email.split('@')[0], avatar_url: null, phone: null, role: metaRole, country: 'Ghana', city: 'Accra', currency: 'GHS', language: 'en', onboarding_complete: true });
            setLoading(false);
            const dest = !explicitReturnTo && metaRole === 'admin' ? '/admin' : returnTo;
            navigate(dest, { state: messageState, replace: true });
            return;
          }
        }
      }
      // Offline fallback when Supabase is not connected
      setTimeout(() => {
        setLoading(false);
        const lowerEmail = email.toLowerCase();
        const role = lowerEmail.includes('admin')
          ? 'admin'
          : (lowerEmail.includes('provider') || lowerEmail.includes('fixer'))
            ? 'provider'
            : 'seeker';
        setProfile({ id: `user-${Date.now()}`, email, full_name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), avatar_url: null, phone: '+233 24 000 0000', role, country: 'Ghana', city: 'Accra', currency: 'GHS', language: 'en', onboarding_complete: true });
        const dest = !explicitReturnTo && role === 'admin' ? '/admin' : returnTo;
        navigate(dest, { state: messageState, replace: true });
      }, 600);
    } catch (err: any) {
      setLoading(false);
      setAuthError(parseAuthError(err));
    }
  };

  const handleResendConfirmation = async () => {
    if (!email) { setInfoNotice('Enter your email address above first.'); return; }
    await supabase.auth.resend({ type: 'signup', email: email.trim() });
    setInfoNotice(`Confirmation email re-sent to ${email}. Check your inbox.`);
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-white flex flex-col justify-between">

        {/* Offline banner */}
        {isOffline && (
          <div className="bg-amber-500 text-white text-xs font-bold py-2 px-4 text-center flex items-center justify-center gap-2 sticky top-0 z-50">
            <WifiOff className="w-4 h-4 animate-pulse" /> You are currently offline. Check your internet connection.
          </div>
        )}

        {/* Header */}
        <header className="border-b border-sky-100 bg-white/95 sticky top-0 z-30 w-full">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <Link to="/welcome" className="flex items-center gap-2 shrink-0">
              <div className="w-9 h-9 rounded-2xl bg-[#38BDF8] flex items-center justify-center shadow-md shadow-sky-200">
                <Wrench className="w-4 h-4 text-white" />
              </div>
              <span className="font-black text-xl tracking-tight text-gray-900">QUICK<span className="text-[#38BDF8]">FIX</span></span>
            </Link>
            <div className="flex items-center gap-2.5">
              {isBackendConnected && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded-full border border-green-200">
                  <CheckCircle className="w-3 h-3" /> Supabase Connected
                </span>
              )}
              <Link to="/auth/signup" state={location.state} className="shrink-0 text-xs font-bold text-[#0284C7] bg-sky-50 px-3 sm:px-4 py-1.5 sm:py-2 rounded-2xl border border-sky-200 hover:bg-sky-100 transition">
                <span className="sm:hidden">Sign Up</span>
                <span className="hidden sm:inline">Don't have an account? Sign Up</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12 lg:py-16 flex-1 flex items-center w-full">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">

            {/* Left col — desktop only */}
            <div className="hidden lg:flex lg:col-span-6 flex-col justify-center pr-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-xs font-extrabold text-[#0284C7] mb-3 w-fit">
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" /> Verified Pro Network
              </span>
              <h2 className="text-4xl font-black text-gray-900 tracking-tight leading-tight mb-4">
                Sign in to manage your appointments & quotes.
              </h2>
              <p className="text-gray-500 text-base leading-relaxed mb-6">
                Connect with verified artisans in your neighborhood. Seamless communication, upfront quotes, and milestone releases.
              </p>
              <div className="p-5 rounded-3xl bg-sky-50/70 border border-sky-200 mb-6">
                <div className="flex items-center gap-1 text-amber-500 mb-2">
                  {[0,1,2,3,4].map(i => <Star key={i} className="w-4 h-4 fill-amber-400" />)}
                  <span className="text-xs font-bold text-gray-700 ml-1">5.0</span>
                </div>
                <p className="text-xs text-gray-700 italic leading-relaxed mb-3">
                  "QuickFix saved our catering setup when an emergency water pump failure occurred. A borehole engineer arrived within 40 minutes!"
                </p>
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-[#38BDF8] text-white flex items-center justify-center text-xs font-bold">BO</div>
                  <div>
                    <span className="text-xs font-bold text-gray-900 block">Bolanle Ogundimu</span>
                    <span className="text-[10px] text-gray-400">Event Coordinator, Lagos</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold text-gray-500">
                <span className="flex items-center gap-1 text-green-600"><ShieldCheck className="w-4 h-4" /> 100% ID Verified</span>
                <span>•</span><span>Direct Messaging</span>
                <span>•</span><span>Zero Hidden Fees</span>
              </div>
            </div>

            {/* Right col — form card */}
            <div className="lg:col-span-6 flex justify-center w-full">
              <div className="w-full max-w-md bg-white rounded-3xl sm:rounded-4xl p-6 sm:p-8 border border-sky-100 shadow-[0_12px_40px_rgba(56,189,248,0.10)]">
                <div className="mb-6">
                  <h1 className="text-2xl font-black text-gray-900 tracking-tight">Welcome Back 👋</h1>
                  <p className="text-gray-500 text-xs mt-1">Sign in to your QuickFix account.</p>
                </div>

                {loginNotice && (
                  <div className="mb-4 p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-[#0284C7] font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <span>{loginNotice}</span>
                  </div>
                )}

                {/* ── Google OAuth Button ── */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={oauthLoading}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border-2 border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300 transition font-semibold text-sm text-gray-700 shadow-sm mb-4 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {oauthLoading ? (
                    <div className="w-5 h-5 border-2 border-gray-300 border-t-[#4285F4] rounded-full animate-spin" />
                  ) : (
                    <GoogleIcon />
                  )}
                  {oauthLoading ? 'Redirecting to Google…' : 'Continue with Google'}
                </button>

                {/* Divider */}
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex-1 h-px bg-sky-100" />
                  <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">or sign in with email</span>
                  <div className="flex-1 h-px bg-sky-100" />
                </div>

                {/* Error alert */}
                {authError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mb-4 p-4 rounded-2xl border text-xs flex items-start gap-3 ${
                      authError.type === 'password' ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : authError.type === 'offline' ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : authError.type === 'unconfirmed' ? 'bg-blue-50 border-blue-200 text-blue-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <div className="shrink-0 mt-0.5">
                      {authError.type === 'password' && <KeyRound className="w-4 h-4 text-amber-600" />}
                      {authError.type === 'offline' && <WifiOff className="w-4 h-4 text-rose-600" />}
                      {authError.type === 'unconfirmed' && <Mail className="w-4 h-4 text-blue-600" />}
                      {authError.type === 'server' && <ServerCrash className="w-4 h-4 text-red-600" />}
                      {(authError.type === 'rate_limit' || authError.type === 'generic') && <AlertTriangle className="w-4 h-4 text-red-600" />}
                    </div>
                    <div className="flex-1">
                      <h4 className="font-bold mb-0.5">{authError.title}</h4>
                      <p className="text-[11px] opacity-90 leading-relaxed">{authError.message}</p>
                      {authError.action === 'resend' && (
                        <button type="button" onClick={handleResendConfirmation} className="mt-2 text-[11px] font-bold text-blue-700 underline">
                          Resend Verification Email ➔
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}

                {infoNotice && (
                  <div className="mb-4 p-3 rounded-2xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0284C7]">{infoNotice}</div>
                )}

                {/* Email form */}
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="input-label">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input type="email" value={email} onChange={e => { setEmail(e.target.value); setAuthError(null); }} placeholder="name@example.com" className="input-field pl-11" required />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="input-label mb-0">Password</label>
                      <button type="button" onClick={() => { if (!email) { alert('Enter your email above first.'); return; } supabase.auth.resetPasswordForEmail(email.trim()).then(() => alert(`Reset link sent to ${email}`)); }} className="text-xs font-bold text-[#0EA5E9] hover:underline">
                        Forgot?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input type={showPassword ? 'text' : 'password'} value={password} onChange={e => { setPassword(e.target.value); setAuthError(null); }} placeholder="••••••••" className="input-field pl-11 pr-11" required />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" fullWidth size="lg" isLoading={loading} className="mt-2 bg-[#38BDF8] hover:bg-[#0EA5E9] shadow-lg shadow-sky-200 text-white font-black py-4">
                    Sign In with Email
                  </Button>

                  <p className="text-[11px] text-center text-gray-400 mt-3">
                    By signing in, you agree to QuickFix's{' '}
                    <Link
                      to="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0284C7] font-bold underline hover:text-[#0369A1]"
                    >
                      Terms & Conditions
                    </Link>.
                  </p>
                </form>

                {/* Bottom link */}
                <div className="mt-6 pt-4 border-t border-sky-50 text-center">
                  <p className="text-xs text-gray-500">
                    Don't have an account?{' '}
                    <Link to="/auth/signup" className="font-bold text-[#0284C7] hover:underline">Sign Up Free</Link>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer className="py-4 border-t border-sky-50 text-center text-xs text-gray-400">
          QUICKFIX © 2026 • Worldwide Service Marketplace •{' '}
          <Link to="/terms" className="text-[#0284C7] font-semibold hover:underline">
            Terms & Conditions
          </Link>
        </footer>
      </div>
    </PageTransition>
  );
}
