import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Wrench, Mail, Lock, User, ArrowRight, Check, Briefcase, CheckCircle,
  WifiOff, AlertTriangle, KeyRound, ServerCrash, UserCheck, Sparkles
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { Button } from '../../components/ui/Button';
import { useAuthStore, useOnboardingStore, saveOAuthIntent, type UserRole } from '../../store/authStore';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

// ─── Google SVG Icon ───────────────────────────────────────────────────────────
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

// ─── Error Parsing ─────────────────────────────────────────────────────────────
interface AuthErrorInfo {
  type: 'password' | 'offline' | 'email_exists' | 'rate_limit' | 'server' | 'generic';
  title: string;
  message: string;
  action?: 'signin';
}

function parseSignupError(err: any): AuthErrorInfo {
  if (!navigator.onLine || err?.message?.includes('Failed to fetch') || err?.message?.includes('NetworkError')) {
    return { type: 'offline', title: 'Offline / Network Error', message: 'Unable to reach the server. Check your internet connection.' };
  }
  const msg = (err?.message || String(err || '')).toLowerCase();
  if (msg.includes('invalid api key') || msg.includes('api key')) {
    return {
      type: 'generic',
      title: 'Invalid Supabase API Key (401)',
      message: 'The VITE_SUPABASE_ANON_KEY in your .env does not match your project URL. Check Supabase Dashboard -> Project Settings -> API to copy the correct Anon Public Key.',
    };
  }
  if (msg.includes('already registered') || msg.includes('user already exists')) {
    return { type: 'email_exists', title: 'Email Already Registered', message: 'An account with this email already exists. Sign in instead?', action: 'signin' };
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('429')) {
    return {
      type: 'rate_limit',
      title: 'Email Rate Limit Reached',
      message: 'Supabase built-in email limit was reached. Wait a few minutes or configure Custom SMTP / disable Confirm Email in Supabase Auth settings.',
    };
  }
  if (msg.includes('password') && (msg.includes('least 6') || msg.includes('short'))) {
    return { type: 'password', title: 'Password Too Short', message: 'Password must be at least 6 characters long.' };
  }
  if (msg.includes('500') || msg.includes('database error')) {
    return { type: 'server', title: 'Database Server Error (500)', message: 'A database trigger is blocking signup. Run google_oauth_profile_trigger.sql in your Supabase SQL editor.' };
  }
  return { type: 'generic', title: 'Registration Error', message: err?.message || 'Unable to create account. Please try again.' };
}

// ─── Component ─────────────────────────────────────────────────────────────────
export default function SignupScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const signupNotice = (location.state as any)?.notice;
  const { isBackendConnected, setUser, setSession } = useAuthStore();
  const { setRole, updateSeekerData, updateProviderData, setStep, setUserId } = useOnboardingStore();
  const [selectedRole, setSelectedRole] = useState<UserRole>('seeker');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [confirmationSentEmail, setConfirmationSentEmail] = useState<string | null>(null);

  useEffect(() => {
    const on = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // ─── Google OAuth ─────────────────────────────────────────────────────────────
  const handleGoogleSignUp = async () => {
    setAuthError(null);
    if (!isSupabaseConfigured()) {
      setAuthError({ type: 'generic', title: 'Supabase Not Configured', message: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.' });
      return;
    }
    setOauthLoading(true);
    const targetOnboarding =
      selectedRole === 'provider' ? '/onboarding/provider' : '/onboarding/seeker';
    saveOAuthIntent({
      role: selectedRole === 'provider' ? 'provider' : 'seeker',
      messageState: (location.state as any)?.messageState,
    });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${targetOnboarding}`,
        queryParams: {
          prompt: 'select_account',
          access_type: 'offline',
        },
      },
    });
    if (error) {
      setAuthError(parseSignupError(error));
      setOauthLoading(false);
    }
  };

  // ─── Email Signup ─────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!fullName || !email || !password) {
      setAuthError({ type: 'generic', title: 'Missing Fields', message: 'Please fill in your name, email, and password.' });
      return;
    }
    if (password.length < 6) {
      setAuthError({ type: 'password', title: 'Password Too Short', message: 'Password must be at least 6 characters.' });
      return;
    }
    if (!navigator.onLine) {
      setAuthError({ type: 'offline', title: 'You Are Offline', message: 'Cannot create an account without an internet connection.' });
      return;
    }
    setLoading(true);
    try {
      let createdUserId = `user-${Date.now()}`;
      if (isBackendConnected) {
        const targetOnboarding =
          selectedRole === 'provider' ? '/onboarding/provider' : '/onboarding/seeker';
        saveOAuthIntent({
          role: selectedRole === 'provider' ? 'provider' : 'seeker',
          messageState: (location.state as any)?.messageState,
        });

        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${targetOnboarding}`,
            data: { full_name: fullName.trim(), role: selectedRole },
          },
        });
        if (signUpErr) { setAuthError(parseSignupError(signUpErr)); setLoading(false); return; }
        if (data.user) {
          createdUserId = data.user.id;
          setUser(data.user);
          if (data.session) {
            setSession(data.session);
            // Direct profile upsert when session is active
            await supabase.from('profiles').upsert({
              id: data.user.id,
              email: email.trim(),
              full_name: fullName.trim(),
              role: selectedRole,
              country: 'Ghana',
              currency: 'GHS',
              language: 'en',
              onboarding_complete: false,
            }).then(() => {});
          } else {
            // Confirm Email is enabled in Supabase: wait for user to verify inbox link
            setConfirmationSentEmail(email.trim());
            setLoading(false);
            return;
          }
        }
      }
      setUserId(createdUserId);
      setRole(selectedRole);
      setStep(1);
      if (selectedRole === 'seeker') {
        updateSeekerData({ fullName: fullName.trim(), email: email.trim(), password });
        navigate('/onboarding/seeker');
      } else {
        updateProviderData({ fullName: fullName.trim(), email: email.trim(), password });
        navigate('/onboarding/provider');
      }
    } catch (err: any) {
      setAuthError(parseSignupError(err));
    } finally {
      setLoading(false);
    }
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
              <Link to="/auth/login" state={location.state} className="shrink-0 text-xs font-bold text-[#0284C7] bg-sky-50 px-3 sm:px-4 py-1.5 sm:py-2 rounded-2xl border border-sky-200 hover:bg-sky-100 transition">
                <span className="sm:hidden">Sign In</span>
                <span className="hidden sm:inline">Already registered? Sign In</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="max-w-md sm:max-w-lg mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 flex-1 flex flex-col justify-center">
          <div className="bg-white rounded-3xl sm:rounded-4xl p-6 sm:p-8 border border-sky-100 shadow-[0_12px_40px_rgba(56,189,248,0.10)]">

            <div className="mb-5">
              <h1 className="text-2xl font-black text-gray-900 tracking-tight">Create Account</h1>
              <p className="text-gray-500 text-xs mt-1">Select your account type then register:</p>
            </div>

            {signupNotice && (
              <div className="mb-4 p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-[#0284C7] font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>{signupNotice}</span>
              </div>
            )}

            {/* Role cards */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              {(['seeker', 'provider'] as const).map(role => (
                <div
                  key={role}
                  onClick={() => setSelectedRole(role)}
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${selectedRole === role ? 'border-[#38BDF8] bg-sky-50/80 ring-2 ring-sky-200' : 'border-gray-200 hover:border-sky-200'}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className={`w-8 h-8 rounded-2xl flex items-center justify-center ${selectedRole === role ? 'bg-[#38BDF8] text-white' : 'bg-gray-100 text-gray-500'}`}>
                      {role === 'seeker' ? <User className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
                    </div>
                    {selectedRole === role && (
                      <div className="w-5 h-5 rounded-full bg-[#38BDF8] flex items-center justify-center text-white">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </div>
                  <h3 className="font-extrabold text-gray-900 text-xs sm:text-sm">{role === 'seeker' ? 'I Need Services' : "I'm a Provider"}</h3>
                  <p className="text-[10px] text-gray-500 mt-0.5">{role === 'seeker' ? 'Find & book fixers' : 'Send quotes & earn'}</p>
                </div>
              ))}
            </div>

            {/* ── Google OAuth Button ── */}
            <button
              type="button"
              onClick={handleGoogleSignUp}
              disabled={oauthLoading}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border-2 border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300 transition font-semibold text-sm text-gray-700 shadow-sm mb-4 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {oauthLoading
                ? <div className="w-5 h-5 border-2 border-gray-300 border-t-[#4285F4] rounded-full animate-spin" />
                : <GoogleIcon />}
              {oauthLoading ? 'Redirecting to Google…' : 'Continue with Google'}
            </button>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-sky-100" />
              <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">or register with email</span>
              <div className="flex-1 h-px bg-sky-100" />
            </div>

            {/* Confirmation email sent banner */}
            {confirmationSentEmail && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-4 rounded-2xl border bg-green-50 border-green-200 text-green-900 text-xs space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold">Verify Your Email to Continue</h4>
                    <p className="text-[11px] leading-relaxed mt-0.5">
                      We sent a confirmation link to <strong>{confirmationSentEmail}</strong>. Click the link in your inbox (or spam folder) to complete your{' '}
                      <strong>{selectedRole}</strong> setup.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 pl-6">
                  <button
                    type="button"
                    onClick={async () => {
                      await supabase.auth.resend({
                        type: 'signup',
                        email: confirmationSentEmail,
                        options: {
                          emailRedirectTo: `${window.location.origin}/onboarding/${selectedRole}`,
                        },
                      });
                    }}
                    className="text-[11px] font-bold text-[#0284C7] underline"
                  >
                    Resend email
                  </button>
                  <Link to="/auth/login" state={location.state} className="text-[11px] font-bold text-green-700 underline">
                    Go to Sign In
                  </Link>
                </div>
              </motion.div>
            )}

            {/* Error alert */}
            {authError && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`mb-4 p-4 rounded-2xl border text-xs flex items-start gap-3 ${
                  authError.type === 'email_exists' ? 'bg-sky-50 border-sky-200 text-sky-950'
                  : authError.type === 'password' || authError.type === 'rate_limit' ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : authError.type === 'offline' ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="shrink-0 mt-0.5">
                  {authError.type === 'email_exists' && <UserCheck className="w-4 h-4 text-[#0284C7]" />}
                  {authError.type === 'password' && <KeyRound className="w-4 h-4 text-amber-600" />}
                  {authError.type === 'offline' && <WifiOff className="w-4 h-4 text-rose-600" />}
                  {authError.type === 'server' && <ServerCrash className="w-4 h-4 text-red-600" />}
                  {(authError.type === 'generic' || authError.type === 'rate_limit') && <AlertTriangle className="w-4 h-4 text-red-600" />}
                </div>
                <div className="flex-1">
                  <h4 className="font-bold mb-0.5">{authError.title}</h4>
                  <p className="text-[11px] opacity-90 leading-relaxed">{authError.message}</p>
                  {authError.action === 'signin' && (
                    <Link to="/auth/login" className="mt-2 text-[11px] font-bold text-[#0284C7] underline block">Click here to Sign In ➔</Link>
                  )}
                </div>
              </motion.div>
            )}

            {/* Email form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="input-label">{selectedRole === 'provider' ? 'Business / Trade Name' : 'Full Name'}</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="text" value={fullName} onChange={e => { setFullName(e.target.value); setAuthError(null); }}
                    placeholder={selectedRole === 'provider' ? 'e.g. Master John Plumbing Works' : 'e.g. Full Name'}
                    className="input-field pl-11 text-xs sm:text-sm" required />
                </div>
              </div>
              <div>
                <label className="input-label">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="email" value={email} onChange={e => { setEmail(e.target.value); setAuthError(null); }}
                    placeholder="name@example.com" className="input-field pl-11 text-xs sm:text-sm" required />
                </div>
              </div>
              <div>
                <label className="input-label">Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="password" value={password} onChange={e => { setPassword(e.target.value); setAuthError(null); }}
                    placeholder="At least 6 characters" className="input-field pl-11 text-xs sm:text-sm" required />
                </div>
              </div>

              {/* Terms and conditions agreement checkbox */}
              <div className="flex items-start gap-2.5 pt-1">
                <input
                  type="checkbox"
                  id="agreeTerms"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-gray-300 text-[#38BDF8] focus:ring-[#38BDF8] cursor-pointer"
                  required
                />
                <label htmlFor="agreeTerms" className="text-[11px] text-gray-500 leading-snug cursor-pointer select-none">
                  I agree to the{' '}
                  <Link
                    to="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0284C7] font-bold underline hover:text-[#0369A1]"
                  >
                    Terms & Conditions
                  </Link>{' '}
                  and the Escrow Protection Policy.
                </label>
              </div>

              <Button type="submit" fullWidth size="lg" isLoading={loading}
                disabled={!agreedTerms}
                rightIcon={<ArrowRight className="w-5 h-5" />}
                className="mt-3 bg-[#38BDF8] hover:bg-[#0EA5E9] shadow-lg shadow-sky-200 text-white font-black py-4 disabled:opacity-50">
                Continue to Onboarding
              </Button>
            </form>

            {/* Bottom link */}
            <div className="mt-6 pt-4 border-t border-sky-50 text-center">
              <p className="text-xs text-gray-500">
                Already have an account?{' '}
                <Link to="/auth/login" className="font-bold text-[#0284C7] hover:underline">Sign In</Link>
              </p>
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
