import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, Session } from '@supabase/supabase-js';
import {
  supabase,
  isSupabaseConfigured,
  api,
  type UserRole,
  type VerificationStatus,
} from '../lib/supabase';

export { type UserRole };

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  phone_verified?: boolean;
  ghana_card_number?: string | null;
  ghana_card_image_url?: string | null;
  id_verified?: boolean;
  verification_status?: VerificationStatus;
  role: UserRole;
  country: string | null;
  city: string | null;
  currency: string;
  language: string;
  onboarding_complete: boolean;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isBackendConnected: boolean;

  setUser: (user: User | null) => void;
  setSession: (session: Session | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setLoading: (loading: boolean) => void;
  initializeAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const OAUTH_INTENT_KEY = 'quickfix_oauth_intent';
export const PENDING_CHAT_KEY = 'quickfix_pending_chat_target';

export function saveOAuthIntent(intent: {
  role?: 'seeker' | 'provider';
  messageState?: unknown;
}) {
  try {
    if (intent.role) {
      localStorage.setItem(
        OAUTH_INTENT_KEY,
        JSON.stringify({ role: intent.role, ts: Date.now() })
      );
    }
    if (intent.messageState) {
      localStorage.setItem(
        PENDING_CHAT_KEY,
        JSON.stringify({ state: intent.messageState, ts: Date.now() })
      );
    }
  } catch {
    // ignore storage quota errors
  }
}

function consumeOAuthRoleIntent(): 'seeker' | 'provider' | null {
  try {
    const raw = localStorage.getItem(OAUTH_INTENT_KEY);
    if (!raw) return null;
    localStorage.removeItem(OAUTH_INTENT_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed?.ts || Date.now() - parsed.ts > 15 * 60 * 1000) return null;
    return parsed.role === 'provider' ? 'provider' : parsed.role === 'seeker' ? 'seeker' : null;
  } catch {
    return null;
  }
}

async function hydrateProfileFromAuthUser(authUser: User): Promise<UserProfile | null> {
  const oauthRole = consumeOAuthRoleIntent();
  let p = await api.getProfile(authUser.id);

  if (!p) {
    const inferredRole: UserRole =
      oauthRole || (authUser.user_metadata?.role as UserRole) || 'seeker';
    const fullName =
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      authUser.email?.split('@')[0] ||
      'QuickFix User';

    await supabase.from('profiles').upsert({
      id: authUser.id,
      email: authUser.email || '',
      full_name: fullName,
      avatar_url: authUser.user_metadata?.avatar_url || null,
      role: inferredRole,
      country: 'Ghana',
      currency: 'GHS',
      language: 'en',
      onboarding_complete: false,
    });
    p = await api.getProfile(authUser.id);
    if (!p) {
      return {
        id: authUser.id,
        email: authUser.email || '',
        full_name: fullName,
        avatar_url: authUser.user_metadata?.avatar_url || null,
        phone: null,
        phone_verified: false,
        role: inferredRole,
        country: 'Ghana',
        city: null,
        currency: 'GHS',
        language: 'en',
        onboarding_complete: false,
      };
    }
  }

  let effectiveRole: UserRole = p.role;
  if (oauthRole && !p.onboarding_complete && p.role !== oauthRole && p.role !== 'admin') {
    effectiveRole = oauthRole;
    await api.updateProfile(authUser.id, { role: oauthRole });
  }

  const provData =
    effectiveRole === 'provider'
      ? await api.getProviderProfile(authUser.id)
      : null;

  return {
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    avatar_url: p.avatar_url || null,
    phone: p.phone || null,
    phone_verified: p.phone_verified ?? provData?.phone_verified ?? false,
    ghana_card_number: provData?.ghana_card_number || null,
    ghana_card_image_url: provData?.ghana_card_image_url || null,
    id_verified: provData?.id_verified ?? false,
    verification_status: provData?.verification_status || 'unverified',
    role: effectiveRole,
    country: p.country || 'Ghana',
    city: p.city || null,
    currency: p.currency || 'GHS',
    language: p.language || 'en',
    onboarding_complete: p.onboarding_complete,
  };
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      session: null,
      profile: null,
      isLoading: true,
      isAuthenticated: false,
      isBackendConnected: false,

      setUser: (user) => set({ user, isAuthenticated: !!user }),
      setSession: (session) => set({ session, isAuthenticated: !!session }),
      setProfile: (profile) => set({ profile, isAuthenticated: !!profile }),
      setLoading: (isLoading) => set({ isLoading }),

      initializeAuth: async () => {
        const configured = isSupabaseConfigured();
        set({ isBackendConnected: configured });

        if (!configured) {
          // When backend is not configured: check existing persisted profile
          const currentProfile = get().profile;
          set({
            isLoading: false,
            isAuthenticated: !!currentProfile,
          });
          return;
        }

        try {
          // Check live Supabase session
          const { data: { session }, error } = await supabase.auth.getSession();
          if (error) {
            console.warn('Error reading session:', error.message);
            set({ isLoading: false });
            return;
          }

          if (session?.user) {
            set({ user: session.user, session, isAuthenticated: true });
            const hydrated = await hydrateProfileFromAuthUser(session.user);
            if (hydrated) set({ profile: hydrated });
          }

          // Listen for ongoing auth state changes
          supabase.auth.onAuthStateChange(async (_event, newSession) => {
            if (newSession?.user) {
              set({ user: newSession.user, session: newSession, isAuthenticated: true });
              const hydrated = await hydrateProfileFromAuthUser(newSession.user);
              if (hydrated) set({ profile: hydrated });
            } else {
              set({ user: null, session: null, isAuthenticated: false, profile: null });
            }
          });
        } catch (err) {
          console.error('Auth initialization error:', err);
        } finally {
          set({ isLoading: false });
        }
      },

      logout: async () => {
        if (isSupabaseConfigured()) {
          try {
            await supabase.auth.signOut();
          } catch (e) {
            console.warn('Supabase sign out warning:', e);
          }
        }
        set({ user: null, session: null, profile: null, isAuthenticated: false });
      },
    }),
    {
      name: 'quickfix-auth',
      partialize: (state) => ({ profile: state.profile }),
    }
  )
);

// Onboarding store
interface OnboardingState {
  role: UserRole | null;
  step: number;
  userId?: string;
  // Seeker data
  seekerData: {
    fullName: string;
    email: string;
    password: string;
    country: string;
    city: string;
    interests: string[];
  };
  // Provider data
  providerData: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    ghanaCardNumber: string;
    ghanaCardImageUrl: string;
    categories: string[];
    businessName: string;
    bio: string;
    serviceArea: string;
    pricingModel: 'hourly' | 'fixed' | 'negotiable';
    basePrice: string;
    currency: string;
    portfolioUrls: string[];
    availability: Record<string, boolean>;
  };

  setRole: (role: UserRole) => void;
  setStep: (step: number) => void;
  setUserId: (id: string) => void;
  updateSeekerData: (data: Partial<OnboardingState['seekerData']>) => void;
  updateProviderData: (data: Partial<OnboardingState['providerData']>) => void;
  reset: () => void;
}

const initialSeekerData = {
  fullName: '', email: '', password: '', country: '', city: '', interests: [],
};

const initialProviderData = {
  fullName: '', email: '', password: '', phone: '', ghanaCardNumber: '', ghanaCardImageUrl: '',
  categories: [], businessName: '', bio: '',
  serviceArea: '', pricingModel: 'hourly' as const, basePrice: '', currency: 'GHS',
  portfolioUrls: [],
  availability: { Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: false, Sun: false },
};

export const useOnboardingStore = create<OnboardingState>()((set) => ({
  role: null,
  step: 0,
  userId: undefined,
  seekerData: initialSeekerData,
  providerData: initialProviderData,

  setRole: (role) => set({ role }),
  setStep: (step) => set({ step }),
  setUserId: (userId) => set({ userId }),
  updateSeekerData: (data) => set((s) => ({ seekerData: { ...s.seekerData, ...data } })),
  updateProviderData: (data) => set((s) => ({ providerData: { ...s.providerData, ...data } })),
  reset: () => set({ role: null, step: 0, userId: undefined, seekerData: initialSeekerData, providerData: initialProviderData }),
}));
