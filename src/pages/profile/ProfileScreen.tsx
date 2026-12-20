import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, Globe, Shield, ShieldCheck, LogOut, ArrowLeft, ChevronRight,
  RefreshCw, Bell, Moon, Sun, HelpCircle, FileText,
  CreditCard, Trash2, Plus, Lock, Check, Building2, AlertTriangle,
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import { useTheme } from '../../contexts/ThemeContext';
import { COUNTRIES, LANGUAGES } from '../../lib/constants';
import { api, showcaseApi, isSupabaseConfigured, isValidUuid } from '../../lib/supabase';
import { GhanaCardVerificationModal } from '../../components/verification/GhanaCardVerificationModal';
import { maskGhanaCard, validatePhoneNumber, checkProviderSetupComplete } from '../../lib/verification';
import {
  disableDeviceNotifications,
  enableDeviceNotifications,
  getDeviceNotifEnabledPref,
  getNotificationPermission,
  isIosDevice,
  isNotificationApiSupported,
  isStandalonePwa,
  isVapidConfigured,
  sendTestDeviceNotification,
} from '../../lib/notifications';
import type { SavedCard } from '../../types/payment';

type SettingsSection =
  | null
  | 'account'
  | 'currency'
  | 'payments'
  | 'notifications'
  | 'appearance'
  | 'help';

interface NotificationPrefs {
  jobAlerts: boolean;
  messageAlerts: boolean;
  escrowAlerts: boolean;
  showOnlineStatus: boolean;
  readReceipts: boolean;
}

interface PayoutBank {
  channel: 'mobile_money' | 'ghipss' | 'nuban';
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

const PAYOUT_BANKS: { channel: PayoutBank['channel']; code: string; name: string }[] = [
  { channel: 'mobile_money', code: 'MTN', name: 'MTN Mobile Money (Ghana)' },
  { channel: 'mobile_money', code: 'VOD', name: 'Telecel Cash (Ghana)' },
  { channel: 'mobile_money', code: 'ATL', name: 'AT Money (Ghana)' },
  { channel: 'ghipss', code: 'GCB', name: 'GCB Bank (Ghana)' },
  { channel: 'ghipss', code: 'ECO', name: 'Ecobank Ghana' },
  { channel: 'ghipss', code: 'ABG', name: 'Absa Bank Ghana' },
  { channel: 'nuban', code: '058', name: 'GTBank (Nigeria)' },
  { channel: 'nuban', code: '057', name: 'Zenith Bank (Nigeria)' },
  { channel: 'nuban', code: '044', name: 'Access Bank (Nigeria)' },
];

export default function ProfileScreen() {
  const navigate = useNavigate();
  const { profile, setProfile, logout } = useAuthStore();
  const notify = useUiStore((s) => s.notify);
  const { theme, toggleTheme } = useTheme();

  const [section, setSection] = useState<SettingsSection>(null);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [devicePerm, setDevicePerm] = useState(() => getNotificationPermission());
  const [devicePushActive, setDevicePushActive] = useState(() => getDeviceNotifEnabledPref(profile?.id));
  const [devicePushBusy, setDevicePushBusy] = useState(false);
  const [devicePushMessage, setDevicePushMessage] = useState<string | null>(null);

  // Account edit fields
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || '');
  const [savingAccount, setSavingAccount] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  // Saved cards
  const [showAddCard, setShowAddCard] = useState(false);
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardExpiry, setNewCardExpiry] = useState('');
  const [savedCards, setSavedCards] = useState<SavedCard[]>(() => {
    try {
      const stored = localStorage.getItem(`quickfix_saved_cards_${profile?.id || 'guest'}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Payout bank (for providers)
  const [payoutBank, setPayoutBank] = useState<PayoutBank>(() => {
    try {
      const stored = localStorage.getItem(`quickfix_payout_bank_${profile?.id || 'guest'}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          channel: parsed.channel || 'mobile_money',
          bankCode: parsed.bankCode || 'MTN',
          bankName: parsed.bankName || 'MTN Mobile Money (Ghana)',
          accountNumber: parsed.accountNumber || '',
          accountName: parsed.accountName || '',
        };
      }
    } catch {
      // ignore
    }
    return {
      channel: 'mobile_money',
      bankCode: 'MTN',
      bankName: 'MTN Mobile Money (Ghana)',
      accountNumber: '',
      accountName: '',
    };
  });
  const [savingBank, setSavingBank] = useState(false);

  // Notification & privacy preferences
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => {
    try {
      const stored = localStorage.getItem(`quickfix_notif_prefs_${profile?.id || 'guest'}`);
      return stored
        ? JSON.parse(stored)
        : {
            jobAlerts: true,
            messageAlerts: true,
            escrowAlerts: true,
            showOnlineStatus: true,
            readReceipts: true,
          };
    } catch {
      return {
        jobAlerts: true,
        messageAlerts: true,
        escrowAlerts: true,
        showOnlineStatus: true,
        readReceipts: true,
      };
    }
  });

  const isProvider = profile?.role === 'provider';

  useEffect(() => {
    if (!isProvider || !profile?.id || !isSupabaseConfigured() || !isValidUuid(profile.id)) return;
    api.getProviderProfile(profile.id).then((prov) => {
      if (prov?.payout_account_number && prov?.payout_bank_code) {
        setPayoutBank({
          channel: prov.payout_channel || 'mobile_money',
          bankCode: prov.payout_bank_code,
          bankName: prov.payout_bank_name || prov.payout_bank_code,
          accountNumber: prov.payout_account_number,
          accountName: prov.payout_account_name || '',
        });
      }
    });
  }, [isProvider, profile?.id]);
  const isVerifiedProvider = !!(
    profile?.id_verified &&
    profile?.verification_status === 'verified' &&
    profile?.ghana_card_number &&
    profile?.phone
  );

  const flashSaved = (title = 'Changes Saved', detail?: string) => {
    setSavedNotice(title);
    notify(title, detail);
    setTimeout(() => setSavedNotice(''), 2000);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingAccount(true);
    const nextName = fullName.trim() || profile.full_name;
    const rawPhone = phone.trim();
    const phoneCheck = rawPhone ? validatePhoneNumber(rawPhone) : null;
    if (isProvider && rawPhone && phoneCheck && !phoneCheck.valid) {
      setSavingAccount(false);
      notify('Invalid Phone Number', phoneCheck.error || 'Enter a valid active phone number', 'warning');
      return;
    }
    const nextPhone = phoneCheck?.valid ? phoneCheck.normalized : rawPhone || null;
    const nextCity = city.trim() || null;

    const changed: string[] = [];
    if (nextName !== profile.full_name) changed.push('Name updated');
    if (nextPhone !== (profile.phone || null)) changed.push(nextPhone ? 'Phone number saved' : 'Phone removed');
    if (nextCity !== (profile.city || null)) changed.push('City updated');

    const updates = {
      full_name: nextName,
      phone: nextPhone,
      city: nextCity,
    };
    setProfile({ ...profile, ...updates });
    if (isSupabaseConfigured() && isValidUuid(profile.id)) {
      await api.updateProfile(profile.id, updates);
      if (nextCity) {
        await showcaseApi.updateProviderPostsCity(profile.id, nextCity, profile.country);
      }
    }
    setSavingAccount(false);
    flashSaved('Profile Updated', changed.length > 0 ? changed.join(' · ') : 'Account details saved');
  };

  const toggleRole = async () => {
    if (!profile || switchingRole) return;
    if (isProvider) {
      setProfile({ ...profile, role: 'seeker' });
      if (isSupabaseConfigured() && isValidUuid(profile.id)) {
        await api.updateProfile(profile.id, { role: 'seeker' });
      }
      flashSaved('Account Mode Switched', 'Now in Seeker mode');
      return;
    }

    // Switching to Provider mode — check whether personal + business provider profile is complete
    setSwitchingRole(true);
    try {
      let provProfile = null;
      let categories: string[] = [];

      if (isSupabaseConfigured() && isValidUuid(profile.id)) {
        const snap = await api.getProviderSetupSnapshot(profile.id);
        provProfile = snap.providerProfile;
        categories = snap.categories;
      }

      const readiness = checkProviderSetupComplete(profile, provProfile, categories);

      if (!readiness.complete) {
        notify(
          'Complete Provider Onboarding',
          'Enter your personal & business profile details to switch to Service Provider mode.',
          'info'
        );
        navigate('/onboarding/provider', {
          state: { fromSwitch: true, missing: readiness.missing },
        });
        return;
      }

      const nextVerStatus = provProfile?.verification_status || profile.verification_status || 'unverified';
      const nextIdVerified = !!(provProfile?.id_verified ?? profile.id_verified);

      setProfile({
        ...profile,
        role: 'provider',
        ghana_card_number: provProfile?.ghana_card_number || profile.ghana_card_number || null,
        ghana_card_image_url: provProfile?.ghana_card_image_url || profile.ghana_card_image_url || null,
        id_verified: nextIdVerified,
        verification_status: nextVerStatus,
        phone_verified: provProfile?.phone_verified ?? profile.phone_verified,
      });

      if (isSupabaseConfigured() && isValidUuid(profile.id)) {
        await api.updateProfile(profile.id, { role: 'provider', onboarding_complete: true });
      }

      flashSaved(
        'Provider Mode Active',
        nextIdVerified
          ? 'Welcome back to your Verified Provider Hub'
          : 'Entered Provider Hub · ID verification pending Admin approval'
      );
      navigate('/home');
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleCountryChange = async (cName: string) => {
    if (!profile) return;
    const found = COUNTRIES.find((c) => c.name === cName);
    const nextCurrency = found ? found.currency : profile.currency;
    setProfile({ ...profile, country: cName, currency: nextCurrency });
    if (isSupabaseConfigured() && isValidUuid(profile.id)) {
      await api.updateProfile(profile.id, { country: cName, currency: nextCurrency });
      if (profile.city) {
        await showcaseApi.updateProviderPostsCity(profile.id, profile.city, cName);
      }
    }
    flashSaved('Region Updated', `${cName} · Currency set to ${nextCurrency}`);
  };

  const handleCurrencyChange = async (nextCurrency: string) => {
    if (!profile) return;
    setProfile({ ...profile, currency: nextCurrency });
    if (isSupabaseConfigured() && isValidUuid(profile.id)) {
      await api.updateProfile(profile.id, { currency: nextCurrency });
    }
    flashSaved('Currency Updated', `All prices now in ${nextCurrency}`);
  };

  const handleLanguageChange = async (nextLang: string) => {
    if (!profile) return;
    setProfile({ ...profile, language: nextLang });
    if (isSupabaseConfigured() && isValidUuid(profile.id)) {
      await api.updateProfile(profile.id, { language: nextLang });
    }
    const label = LANGUAGES.find((l) => l.code === nextLang)?.name || nextLang;
    flashSaved('Language Updated', `Display language set to ${label}`);
  };

  const saveCardsToStorage = (cards: SavedCard[]) => {
    setSavedCards(cards);
    try {
      localStorage.setItem(`quickfix_saved_cards_${profile?.id || 'guest'}`, JSON.stringify(cards));
    } catch {
      // ignore
    }
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = newCardNumber.replace(/\s+/g, '');
    if (cleanNum.length < 12) return;
    const [expMonth, expYear] = newCardExpiry.split('/').map((s) => parseInt(s.trim(), 10));
    const newCard: SavedCard = {
      id: `card-${Date.now()}`,
      last4: cleanNum.slice(-4),
      brand: cleanNum.startsWith('4') ? 'visa' : cleanNum.startsWith('5') ? 'mastercard' : 'verve',
      expMonth: expMonth || 12,
      expYear: expYear || 28,
      isDefault: savedCards.length === 0,
      addedAt: new Date().toISOString(),
    };
    saveCardsToStorage([...savedCards, newCard]);
    setNewCardNumber('');
    setNewCardExpiry('');
    setShowAddCard(false);
    flashSaved('Card Added', `•••• ${newCard.last4} saved for quick checkout`);
  };

  const handleDeleteCard = (cardId: string) => {
    saveCardsToStorage(savedCards.filter((c) => c.id !== cardId));
    flashSaved('Card Removed', 'Payment method deleted');
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutBank.accountNumber.trim() || !payoutBank.accountName.trim()) {
      notify('Missing Details', 'Enter your account/wallet number and account name.', 'warning');
      return;
    }
    setSavingBank(true);
    try {
      try {
        localStorage.setItem(`quickfix_payout_bank_${profile?.id || 'guest'}`, JSON.stringify(payoutBank));
      } catch {
        // ignore
      }
      if (profile?.id && isSupabaseConfigured() && isValidUuid(profile.id)) {
        const { error } = await api.savePayoutAccount(profile.id, {
          payout_channel: payoutBank.channel,
          payout_bank_name: payoutBank.bankName,
          payout_bank_code: payoutBank.bankCode,
          payout_account_number: payoutBank.accountNumber.trim(),
          payout_account_name: payoutBank.accountName.trim(),
        });
        if (error) {
          notify('Saved Locally Only', 'Run escrow_security_hardening.sql to sync payout accounts to Supabase.', 'warning');
          return;
        }
      }
      flashSaved('Payout Account Saved', payoutBank.bankName ? `${payoutBank.bankName} linked for Paystack payouts` : 'Details updated');
    } finally {
      setSavingBank(false);
    }
  };

  const toggleNotifPref = (key: keyof NotificationPrefs) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    try {
      localStorage.setItem(`quickfix_notif_prefs_${profile?.id || 'guest'}`, JSON.stringify(next));
    } catch {
      // ignore
    }
    const labels: Record<keyof NotificationPrefs, string> = {
      jobAlerts: 'Job & Quote Alerts',
      messageAlerts: 'Chat Message Alerts',
      escrowAlerts: 'Safe Payment Updates',
      showOnlineStatus: 'Online Status',
      readReceipts: 'Read Receipts',
    };
    flashSaved(labels[key], next[key] ? 'Turned on' : 'Turned off');
  };

  const SECTION_TITLES: Record<Exclude<SettingsSection, null>, string> = {
    account: 'Account & Profile',
    currency: 'Region, Currency & Language',
    payments: 'Payments & Payouts',
    notifications: 'Notifications & Privacy',
    appearance: 'Theme & Appearance',
    help: 'Help, Legal & Safety',
  };

  return (
    <PageTransition>
      <div className="pb-14 max-w-2xl mx-auto px-4 sm:px-6 pt-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => (section ? setSection(null) : navigate(-1))}
              className="w-9 h-9 rounded-xl bg-white dark:bg-gray-900 border border-sky-100 dark:border-gray-800 flex items-center justify-center text-gray-700 dark:text-gray-300 shadow-xs hover:bg-sky-50 dark:hover:bg-gray-800 transition"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white tracking-tight">
              {section ? SECTION_TITLES[section] : 'Settings'}
            </h1>
          </div>

          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30 px-2.5 py-1 rounded-full border border-green-200 dark:border-green-800">
              <Check className="w-3 h-3" /> {savedNotice}
            </span>
          )}
        </div>

        <AnimatePresence mode="wait">
          {/* ════════════════════════════════════════════════════════════════════
              MAIN WHATSAPP-STYLE SETTINGS LIST
          ════════════════════════════════════════════════════════════════════ */}
          {section === null ? (
            <motion.div
              key="settings-main"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* Profile Header Row */}
              <button
                onClick={() => setSection('account')}
                className="w-full bg-white dark:bg-gray-900 rounded-3xl p-4 border border-sky-100 dark:border-gray-800 shadow-sm flex items-center justify-between gap-3 text-left hover:bg-sky-50/40 dark:hover:bg-gray-800/60 transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-brand flex items-center justify-center text-white font-black text-xl shadow-md shadow-sky-200/60 shrink-0">
                    {profile?.full_name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-extrabold text-base text-gray-900 dark:text-white truncate">
                        {profile?.full_name || 'QuickFix User'}
                      </h2>
                      <span className="text-[9px] font-black text-[#0284C7] dark:text-sky-400 bg-sky-50 dark:bg-sky-900/30 px-2 py-0.5 rounded-full border border-sky-200 dark:border-sky-800 uppercase shrink-0">
                        {profile?.role || 'Seeker'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {profile?.email || 'user@quickfix.app'}
                    </p>
                    <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5 truncate">
                      {[profile?.city, profile?.country].filter(Boolean).join(', ') || 'Tap to complete profile'} ·{' '}
                      <span className="font-bold text-[#0284C7] dark:text-sky-400">{profile?.currency || 'GHS'}</span>
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
              </button>

              {/* Group 1: Account & Preferences */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-sky-100 dark:border-gray-800 shadow-sm divide-y divide-sky-50 dark:divide-gray-800 overflow-hidden">
                <SettingsRow
                  icon={<User className="w-4 h-4" />}
                  iconBg="bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400"
                  title="Account & Profile"
                  subtitle={`Edit name, phone, city · Mode: ${isProvider ? 'Provider' : 'Seeker'}`}
                  onClick={() => setSection('account')}
                />
                {isProvider && (
                  <SettingsRow
                    icon={isVerifiedProvider ? <ShieldCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                    iconBg={
                      isVerifiedProvider
                        ? 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                        : 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'
                    }
                    title="Ghana Card & Phone Verification"
                    subtitle={
                      isVerifiedProvider
                        ? `Verified ID · ${maskGhanaCard(profile?.ghana_card_number)}`
                        : 'Required: Enter Ghana Card & Phone to verify'
                    }
                    onClick={() => setShowVerifyModal(true)}
                  />
                )}
                <SettingsRow
                  icon={<Globe className="w-4 h-4" />}
                  iconBg="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                  title="Country, Currency & Language"
                  subtitle={`${profile?.country || 'Ghana'} · ${profile?.currency || 'GHS'}`}
                  onClick={() => setSection('currency')}
                />
                <SettingsRow
                  icon={<CreditCard className="w-4 h-4" />}
                  iconBg="bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400"
                  title="Payments & Payouts"
                  subtitle={`${savedCards.length} saved card${savedCards.length === 1 ? '' : 's'} · Paystack`}
                  onClick={() => setSection('payments')}
                />
              </div>

              {/* Group 2: App Experience */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-sky-100 dark:border-gray-800 shadow-sm divide-y divide-sky-50 dark:divide-gray-800 overflow-hidden">
                <SettingsRow
                  icon={<Bell className="w-4 h-4" />}
                  iconBg="bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                  title="Notifications & Privacy"
                  subtitle="Job alerts, messages, online visibility"
                  onClick={() => setSection('notifications')}
                />
                <SettingsRow
                  icon={theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  iconBg="bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400"
                  title="Theme & Appearance"
                  subtitle={theme === 'dark' ? 'Dark Mode active' : 'Light Mode active'}
                  onClick={() => setSection('appearance')}
                />
              </div>

              {/* Group 3: Support & Legal */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl border border-sky-100 dark:border-gray-800 shadow-sm divide-y divide-sky-50 dark:divide-gray-800 overflow-hidden">
                <SettingsRow
                  icon={<HelpCircle className="w-4 h-4" />}
                  iconBg="bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400"
                  title="Help, Legal & Safety"
                  subtitle="Terms & Conditions, 70/30 Safe Payment Guide"
                  onClick={() => setSection('help')}
                />
              </div>

              {/* Sign out */}
              <button
                onClick={() => {
                  logout();
                  navigate('/welcome');
                }}
                className="w-full bg-white dark:bg-gray-900 rounded-3xl p-4 border border-red-100 dark:border-red-900/40 shadow-sm flex items-center justify-center gap-2 text-xs font-extrabold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition"
              >
                <LogOut className="w-4 h-4" /> Sign Out of QuickFix
              </button>
            </motion.div>
          ) : (
            /* ════════════════════════════════════════════════════════════════════
               SUB-PAGES
            ════════════════════════════════════════════════════════════════════ */
            <motion.div
              key={section}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* ── 1. ACCOUNT & PROFILE ── */}
              {section === 'account' && (
                <>
                  <form
                    onSubmit={handleSaveAccount}
                    className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-4"
                  >
                    <div>
                      <label className="input-label dark:text-gray-300">Full Name</label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="input-label dark:text-gray-300">Phone Number</label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+233 24 000 0000"
                        className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="input-label dark:text-gray-300">City</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Accra, Lagos, London"
                        className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingAccount}
                      className="w-full py-3 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-md shadow-sky-200/50 transition disabled:opacity-60"
                    >
                      {savingAccount ? 'Saving…' : 'Save Profile Changes'}
                    </button>
                  </form>

                  {isProvider && (() => {
                    const isPending = !isVerifiedProvider && profile?.verification_status === 'pending' && !!profile?.ghana_card_number;
                    const isRejected = !isVerifiedProvider && profile?.verification_status === 'rejected';
                    return (
                    <div
                      className={`p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isVerifiedProvider
                          ? 'bg-green-50/80 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                          : isPending
                            ? 'bg-sky-50/80 dark:bg-sky-900/20 border-sky-200 dark:border-sky-800'
                            : isRejected
                              ? 'bg-rose-50/90 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800'
                              : 'bg-amber-50/90 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isVerifiedProvider
                              ? 'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400'
                              : isPending
                                ? 'bg-sky-100 dark:bg-sky-900/40 text-[#0284C7] dark:text-sky-400'
                                : isRejected
                                  ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400'
                                  : 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {isVerifiedProvider ? <ShieldCheck className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                        </div>
                        <div>
                          <span
                            className={`text-[10px] uppercase font-bold tracking-wider block ${
                              isVerifiedProvider
                                ? 'text-green-700 dark:text-green-400'
                                : isPending
                                  ? 'text-[#0284C7] dark:text-sky-400'
                                  : isRejected
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {isVerifiedProvider
                              ? 'Verified ID Active'
                              : isPending
                                ? 'Pending Admin Review'
                                : isRejected
                                  ? 'Verification Rejected'
                                  : 'ID Verification Required'}
                          </span>
                          <h3 className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">
                            {isVerifiedProvider || isPending
                              ? `Ghana Card: ${maskGhanaCard(profile?.ghana_card_number)}`
                              : 'Submit Your Ghana Card & Photo'}
                          </h3>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                            {isVerifiedProvider
                              ? `Verified SIM: ${profile?.phone}`
                              : isPending
                                ? 'QuickFix Admin is reviewing your Ghana Card photo to activate your badge.'
                                : isRejected
                                  ? 'Please upload a clear Ghana Card photo and re-submit for review.'
                                  : 'Submit your SIM-linked Ghana Card ID, SIM Number, and card photo for Admin approval.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowVerifyModal(true)}
                        className={`px-4 py-2.5 rounded-2xl text-xs font-bold shadow-sm transition shrink-0 ${
                          isVerifiedProvider
                            ? 'bg-white dark:bg-gray-800 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700 hover:bg-green-50'
                            : 'bg-[#38BDF8] hover:bg-[#0EA5E9] text-white'
                        }`}
                      >
                        {isVerifiedProvider ? 'Update ID' : isPending ? 'Update Submission' : isRejected ? 'Re-submit ID' : 'Verify Now'}
                      </button>
                    </div>
                    );
                  })()}

                  <div className="p-5 rounded-3xl bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#0EA5E9] tracking-wider block">
                        Dual Marketplace Account
                      </span>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">
                        Switch to {isProvider ? 'Seeker Mode' : 'Provider Mode'}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {isProvider
                          ? 'Looking to hire plumbers, mechanics, or other professionals?'
                          : 'Complete your personal & business profile onboarding to offer trades and earn.'}
                      </p>
                    </div>
                    <button
                      onClick={toggleRole}
                      disabled={switchingRole}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold shadow-md shadow-sky-200 transition shrink-0 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${switchingRole ? 'animate-spin' : ''}`} />
                      {switchingRole
                        ? 'Checking profile…'
                        : `Switch to ${isProvider ? 'Seeker' : 'Provider'}`}
                    </button>
                  </div>
                </>
              )}

              {/* ── 2. COUNTRY, CURRENCY & LANGUAGE ── */}
              {section === 'currency' && (
                <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-4">
                  <div>
                    <label className="input-label dark:text-gray-300">Country</label>
                    <select
                      value={profile?.country || 'Ghana'}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs cursor-pointer"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.name}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="input-label dark:text-gray-300">Active Currency</label>
                    <select
                      value={profile?.currency || 'GHS'}
                      onChange={(e) => handleCurrencyChange(e.target.value)}
                      className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs cursor-pointer"
                    >
                      {Array.from(new Map(COUNTRIES.map((c) => [c.currency, c])).values()).map((c) => (
                        <option key={c.currency} value={c.currency}>
                          {c.currency} ({c.currencySymbol})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="input-label dark:text-gray-300">Display Language</label>
                    <select
                      value={profile?.language || 'en'}
                      onChange={(e) => handleLanguageChange(e.target.value)}
                      className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs cursor-pointer"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* ── 3. PAYMENTS & PAYOUTS ── */}
              {section === 'payments' && (
                <>
                  <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">Saved Payment Cards</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Used for 1-tap Paystack payments</p>
                      </div>
                      <button
                        onClick={() => setShowAddCard((v) => !v)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 text-xs font-bold hover:bg-sky-100 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showAddCard ? 'Cancel' : 'Add Card'}</span>
                      </button>
                    </div>

                    {showAddCard && (
                      <form
                        onSubmit={handleAddCard}
                        className="bg-sky-50/50 dark:bg-gray-800/60 rounded-2xl p-4 mb-3 border border-sky-100 dark:border-gray-700 space-y-3"
                      >
                        <p className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                          Add Card Details (Encrypted via Paystack)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="text-[10px] text-gray-500 dark:text-gray-400 block mb-1">Card Number</label>
                            <input
                              type="text"
                              required
                              maxLength={19}
                              placeholder="4084 0000 0000 0000"
                              value={newCardNumber}
                              onChange={(e) => setNewCardNumber(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-gray-500 dark:text-gray-400 block mb-1">Expiry (MM/YY)</label>
                            <input
                              type="text"
                              required
                              maxLength={5}
                              placeholder="12/28"
                              value={newCardExpiry}
                              onChange={(e) => setNewCardExpiry(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="submit"
                            className="px-4 py-1.5 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold transition shadow-sm"
                          >
                            Save Card
                          </button>
                        </div>
                      </form>
                    )}

                    {savedCards.length === 0 ? (
                      <div className="py-6 text-center bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
                        <CreditCard className="w-6 h-6 text-gray-400 mx-auto mb-1.5" />
                        <p className="text-xs font-medium text-gray-600 dark:text-gray-400">No saved cards yet</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {savedCards.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-900/40 text-[#0284C7] dark:text-sky-400 flex items-center justify-center font-bold text-xs uppercase">
                                {c.brand}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-gray-900 dark:text-white font-mono">
                                    •••• {c.last4}
                                  </span>
                                  {c.isDefault && (
                                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-gray-400 dark:text-gray-500">
                                  Expires {String(c.expMonth).padStart(2, '0')}/{c.expYear}
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={() => handleDeleteCard(c.id)}
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition"
                              title="Remove card"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Provider Payout Bank Account */}
                  <form
                    onSubmit={handleSaveBank}
                    className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">Payout Bank / MoMo Account</h3>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400">Where Paystack transfers your 98% job payouts</p>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase block mb-1">
                        Bank or Mobile Money Provider
                      </label>
                      <select
                        value={payoutBank.bankCode}
                        onChange={(e) => {
                          const found = PAYOUT_BANKS.find((b) => b.code === e.target.value);
                          if (found) {
                            setPayoutBank({
                              ...payoutBank,
                              channel: found.channel,
                              bankCode: found.code,
                              bankName: found.name,
                            });
                          }
                        }}
                        className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs cursor-pointer"
                      >
                        {PAYOUT_BANKS.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={payoutBank.accountNumber}
                      onChange={(e) => setPayoutBank({ ...payoutBank, accountNumber: e.target.value })}
                      placeholder={payoutBank.channel === 'mobile_money' ? 'MoMo Number (e.g. 0241234567)' : 'Bank Account Number'}
                      className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                    />
                    <input
                      type="text"
                      value={payoutBank.accountName}
                      onChange={(e) => setPayoutBank({ ...payoutBank, accountName: e.target.value })}
                      placeholder="Registered Account / MoMo Name"
                      className="input-field dark:bg-gray-800 dark:border-gray-700 dark:text-white text-xs"
                    />
                    <button
                      type="submit"
                      disabled={savingBank}
                      className="w-full py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition disabled:opacity-60"
                    >
                      {savingBank ? 'Saving…' : 'Save Payout Account'}
                    </button>
                  </form>
                </>
              )}

              {/* ── 4. NOTIFICATIONS & PRIVACY ── */}
              {section === 'notifications' && (
                <div className="space-y-4">
                  {/* Phone & Laptop OS Push Notifications */}
                  <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-200 dark:border-sky-800/70 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
                          <Bell className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">
                            Phone & Laptop Notifications
                          </h3>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">
                            Receive real system alerts on Windows, macOS, Android, and iPhone/iPad (PWA) — not just inside the app.
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 border ${
                          devicePerm === 'granted' && devicePushActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                            : devicePerm === 'denied'
                              ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800'
                        }`}
                      >
                        {devicePerm === 'granted' && devicePushActive
                          ? 'Active'
                          : devicePerm === 'denied'
                            ? 'Blocked'
                            : 'Off'}
                      </span>
                    </div>

                    {isIosDevice() && !isStandalonePwa() && !isNotificationApiSupported() && (
                      <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
                        On iPhone/iPad, tap <strong>Share → Add to Home Screen</strong> in Safari, then open QuickFix from your Home Screen to enable system notifications.
                      </div>
                    )}

                    {devicePushMessage && (
                      <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 text-[11px] font-medium text-[#0284C7] dark:text-sky-300">
                        {devicePushMessage}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {devicePerm === 'granted' && devicePushActive ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await sendTestDeviceNotification();
                              if (ok) {
                                flashSaved('Test Alert Sent', 'Check your phone or laptop notification tray');
                              } else {
                                notify('Alert Blocked', 'Could not show system notification.', 'warning');
                              }
                            }}
                            className="px-4 py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-sm transition"
                          >
                            Send Test Notification
                          </button>
                          <button
                            type="button"
                            disabled={devicePushBusy}
                            onClick={async () => {
                              setDevicePushBusy(true);
                              await disableDeviceNotifications(profile?.id);
                              setDevicePushActive(false);
                              setDevicePerm(getNotificationPermission());
                              setDevicePushMessage('System notifications turned off for this device.');
                              setDevicePushBusy(false);
                              flashSaved('Device Alerts Off', 'You will only see in-app badges');
                            }}
                            className="px-4 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold transition disabled:opacity-60"
                          >
                            Turn Off on This Device
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={devicePushBusy}
                          onClick={async () => {
                            setDevicePushBusy(true);
                            const res = await enableDeviceNotifications(profile?.id);
                            setDevicePerm(getNotificationPermission());
                            setDevicePushActive(res.ok);
                            setDevicePushMessage(res.message);
                            setDevicePushBusy(false);
                            if (res.ok) {
                              await sendTestDeviceNotification();
                              flashSaved('Device Alerts Active 🔔', 'Test alert sent to this device');
                            } else {
                              notify('Notifications Not Enabled', res.message, 'warning');
                            }
                          }}
                          className="px-4 py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-md shadow-sky-200/70 dark:shadow-none transition disabled:opacity-60"
                        >
                          {devicePushBusy ? 'Activating…' : 'Enable Phone & Laptop Alerts'}
                        </button>
                      )}
                    </div>

                    {!isVapidConfigured() && (
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-relaxed">
                        Live OS alerts work whenever QuickFix is open or minimized. Add <code className="font-mono">VITE_VAPID_PUBLIC_KEY</code> & Edge Function VAPID secrets for Web Push even when the browser is fully closed.
                      </p>
                    )}
                  </div>

                  <div className="bg-white dark:bg-gray-900 rounded-3xl border border-sky-100 dark:border-gray-800 shadow-sm divide-y divide-sky-50 dark:divide-gray-800 overflow-hidden">
                    <ToggleRow
                      icon={<Bell className="w-4 h-4 text-[#38BDF8]" />}
                      title="Job & Quote Alerts"
                      subtitle="Notify when new requests or quotes arrive"
                      checked={notifPrefs.jobAlerts}
                      onChange={() => toggleNotifPref('jobAlerts')}
                    />
                    <ToggleRow
                      icon={<Bell className="w-4 h-4 text-[#38BDF8]" />}
                      title="Chat Message Alerts"
                      subtitle="Alerts for new direct messages"
                      checked={notifPrefs.messageAlerts}
                      onChange={() => toggleNotifPref('messageAlerts')}
                    />
                    <ToggleRow
                      icon={<Shield className="w-4 h-4 text-emerald-500" />}
                      title="Safe Payment Updates"
                      subtitle="Notify on 70% deposit, proof photos & payouts"
                      checked={notifPrefs.escrowAlerts}
                      onChange={() => toggleNotifPref('escrowAlerts')}
                    />
                    <ToggleRow
                      icon={<Lock className="w-4 h-4 text-violet-500" />}
                      title="Show Online Status"
                      subtitle="Let others see when you're active"
                      checked={notifPrefs.showOnlineStatus}
                      onChange={() => toggleNotifPref('showOnlineStatus')}
                    />
                    <ToggleRow
                      icon={<Check className="w-4 h-4 text-sky-500" />}
                      title="Read Receipts"
                      subtitle="Show when messages have been read"
                      checked={notifPrefs.readReceipts}
                      onChange={() => toggleNotifPref('readReceipts')}
                    />
                  </div>
                </div>
              )}

              {/* ── 5. APPEARANCE ── */}
              {section === 'appearance' && (
                <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center text-[#38BDF8]">
                        {theme === 'dark' ? (
                          <Moon className="w-5 h-5 text-sky-400" />
                        ) : (
                          <Sun className="w-5 h-5 text-amber-500" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">Dark Mode</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {theme === 'dark' ? 'Dark theme is active' : 'Light theme is active'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const nextTheme = theme === 'dark' ? 'Light' : 'Dark';
                        toggleTheme();
                        notify('Theme Updated', `${nextTheme} mode enabled`);
                      }}
                      className={`relative w-14 h-8 rounded-full transition-colors focus:outline-none p-1 ${
                        theme === 'dark' ? 'bg-[#38BDF8]' : 'bg-gray-200'
                      }`}
                      aria-label="Toggle theme"
                    >
                      <div
                        className={`w-6 h-6 rounded-full bg-white shadow-md flex items-center justify-center transition-transform ${
                          theme === 'dark' ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      >
                        {theme === 'dark' ? (
                          <Moon className="w-3.5 h-3.5 text-[#0284C7]" />
                        ) : (
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                        )}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* ── 6. HELP, LEGAL & SAFETY ── */}
              {section === 'help' && (
                <div className="space-y-4">
                  <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-3">
                    <div className="flex items-center gap-2.5">
                      <Shield className="w-5 h-5 text-[#0284C7]" />
                      <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">How Safe Payment Works</h3>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                      1. Pay <strong>70%</strong> safely upfront — funds are held until work starts.
                      <br />
                      2. The fixer uploads completion photos when finished.
                      <br />
                      3. Once you approve, pay the remaining <strong>30%</strong> and <strong>98%</strong> is released to the fixer.
                    </p>
                  </div>

                  <Link
                    to="/terms"
                    className="w-full bg-white dark:bg-gray-900 rounded-3xl p-4 border border-sky-100 dark:border-gray-800 shadow-sm flex items-center justify-between text-left hover:bg-sky-50/50 dark:hover:bg-gray-800 transition"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-[#0284C7] dark:text-sky-400 flex items-center justify-center">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white block">Terms & Conditions</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400">
                          Full escrow rules, verification policy, conduct & privacy
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </Link>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <GhanaCardVerificationModal
          isOpen={showVerifyModal}
          onClose={() => setShowVerifyModal(false)}
          onVerified={() => {
            const latest = useAuthStore.getState().profile;
            if (latest?.phone) setPhone(latest.phone);
          }}
        />
      </div>
    </PageTransition>
  );
}

function SettingsRow({
  icon,
  iconBg,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sky-50/50 dark:hover:bg-gray-800/60 transition"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{title}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{subtitle}</p>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
    </button>
  );
}

function ToggleRow({
  icon,
  title,
  subtitle,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{title}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{subtitle}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onChange}
        className={`relative w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
          checked ? 'bg-[#38BDF8]' : 'bg-gray-200 dark:bg-gray-700'
        }`}
      >
        <div
          className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
