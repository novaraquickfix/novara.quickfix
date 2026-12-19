import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck, Users, Briefcase, Banknote, Clock, CheckCircle2,
  XCircle, Search, RefreshCw, Eye, Phone, Mail, MapPin,
  CreditCard, AlertTriangle, Star, Wrench, ArrowLeft, X,
  Ban, Unlock, Receipt, FileText, Sparkles, Lock,
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import {
  adminApi,
  escrowApi,
  isSupabaseConfigured,
  type AdminProviderDetail,
  type AdminDashboardSnapshot,
  type VerificationStatus,
} from '../../lib/supabase';
import type { EscrowTransaction, EscrowStatus } from '../../types/escrow';
import { formatMoney } from '../../lib/bookingChat';
import { SERVICE_CATEGORIES } from '../../lib/constants';
import { resolveGhanaCardImageUrl } from '../../lib/verification';
import { triggerServerPushNotification } from '../../lib/notifications';

type AdminTab = 'overview' | 'providers' | 'works' | 'financials' | 'requests';
type ProviderFilter = 'all' | 'needs_verification' | 'verified' | 'rejected' | 'online';
type WorkFilter = 'in_progress' | 'pending' | 'released' | 'disputed' | 'all';

const IN_PROGRESS_STATUSES: EscrowStatus[] = [
  'deposit_paid',
  'work_in_progress',
  'completion_uploaded',
  'seeker_approved',
  'balance_paid',
];

const STAGE_BADGE: Record<EscrowStatus, { label: string; cls: string }> = {
  pending:             { label: 'Awaiting 70%',      cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800' },
  deposit_paid:        { label: '70% Funded',        cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800' },
  work_in_progress:    { label: 'Work In Progress',  cls: 'bg-sky-50 text-[#0284C7] border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800' },
  completion_uploaded: { label: 'Proof Submitted',   cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800' },
  seeker_approved:     { label: 'Approved',          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800' },
  balance_paid:        { label: 'Releasing',         cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800' },
  released:            { label: 'Paid Out',          cls: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800' },
  disputed:            { label: 'Disputed',          cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800' },
  refunded:            { label: 'Refunded',          cls: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700' },
};

const CAT_LABEL_MAP = new Map(SERVICE_CATEGORIES.map((c) => [c.id, `${c.icon} ${c.label}`]));

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export default function AdminDashboardScreen() {
  const navigate = useNavigate();
  const { profile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot>({
    providers: [],
    escrows: [],
    payments: [],
    jobRequests: [],
    profiles: [],
    showcasePosts: [],
  });

  const [providerQuery, setProviderQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('all');
  const [workFilter, setWorkFilter] = useState<WorkFilter>('in_progress');
  const [selectedProvider, setSelectedProvider] = useState<AdminProviderDetail | null>(null);
  const [selectedProviderCardUrl, setSelectedProviderCardUrl] = useState<string | null>(null);
  const [loadingCardImage, setLoadingCardImage] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const raw = selectedProvider?.ghana_card_image_url;
    if (!raw) {
      setSelectedProviderCardUrl(null);
      setLoadingCardImage(false);
      return;
    }
    setLoadingCardImage(true);
    resolveGhanaCardImageUrl(raw)
      .then((resolved) => {
        if (active) setSelectedProviderCardUrl(resolved);
      })
      .finally(() => {
        if (active) setLoadingCardImage(false);
      });
    return () => {
      active = false;
    };
  }, [selectedProvider?.ghana_card_image_url]);

  const isAdmin = profile?.role === 'admin';

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getDashboardData();
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadSnapshot();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadSnapshot]);

  // Compute earnings & works stats per provider user_id
  const providerStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        earned: number;
        inProgressAmount: number;
        inProgressCount: number;
        completedCount: number;
        currency: string;
        escrows: EscrowTransaction[];
      }
    >();

    for (const esc of snapshot.escrows as EscrowTransaction[]) {
      const entry = map.get(esc.provider_id) || {
        earned: 0,
        inProgressAmount: 0,
        inProgressCount: 0,
        completedCount: 0,
        currency: esc.currency || 'GHS',
        escrows: [],
      };
      entry.escrows.push(esc);
      if (esc.status === 'released') {
        entry.earned += Number(esc.provider_payout_amount || 0);
        entry.completedCount += 1;
      } else if (IN_PROGRESS_STATUSES.includes(esc.status)) {
        entry.inProgressAmount += Number(esc.total_amount || 0);
        entry.inProgressCount += 1;
      }
      map.set(esc.provider_id, entry);
    }
    return map;
  }, [snapshot.escrows]);

  // Multi-currency platform revenue & amounts made summary
  const currencyTotals = useMemo(() => {
    const byCurr = new Map<
      string,
      {
        currency: string;
        grossVolume: number;
        providerPayouts: number;
        platformFees: number;
        activeEscrowValue: number;
      }
    >();

    for (const esc of snapshot.escrows as EscrowTransaction[]) {
      const curr = esc.currency || 'GHS';
      const row = byCurr.get(curr) || {
        currency: curr,
        grossVolume: 0,
        providerPayouts: 0,
        platformFees: 0,
        activeEscrowValue: 0,
      };
      if (esc.status !== 'refunded') {
        row.grossVolume += Number(esc.total_amount || 0);
      }
      if (esc.status === 'released') {
        row.providerPayouts += Number(esc.provider_payout_amount || 0);
        row.platformFees += Number(esc.platform_fee_amount || 0);
      } else if (IN_PROGRESS_STATUSES.includes(esc.status)) {
        row.activeEscrowValue += Number(esc.total_amount || 0);
      }
      byCurr.set(curr, row);
    }
    return [...byCurr.values()];
  }, [snapshot.escrows]);

  const counts = useMemo(() => {
    const totalProviders = snapshot.providers.length;
    const verifiedProviders = snapshot.providers.filter(
      (p) => p.verification_status === 'verified' && p.id_verified
    ).length;
    const pendingProviders = snapshot.providers.filter(
      (p) => p.verification_status !== 'verified' && p.verification_status !== 'rejected'
    ).length;
    const inProgressWorks = snapshot.escrows.filter((e) =>
      IN_PROGRESS_STATUSES.includes(e.status)
    ).length;
    const disputedWorks = snapshot.escrows.filter((e) => e.status === 'disputed').length;
    const totalSeekers = snapshot.profiles.filter((p) => p.role === 'seeker').length;

    return {
      totalProviders,
      verifiedProviders,
      pendingProviders,
      inProgressWorks,
      disputedWorks,
      totalSeekers,
    };
  }, [snapshot]);

  const filteredProviders = useMemo(() => {
    const q = providerQuery.trim().toLowerCase();
    return snapshot.providers.filter((p) => {
      const matchesFilter =
        providerFilter === 'all'
          ? true
          : providerFilter === 'verified'
            ? p.verification_status === 'verified' && p.id_verified
            : providerFilter === 'needs_verification'
              ? p.verification_status !== 'verified' && p.verification_status !== 'rejected'
              : providerFilter === 'rejected'
                ? p.verification_status === 'rejected'
                : p.is_online;

      if (!matchesFilter) return false;
      if (!q) return true;

      return (
        p.business_name.toLowerCase().includes(q) ||
        (p.profile?.full_name || '').toLowerCase().includes(q) ||
        (p.profile?.email || '').toLowerCase().includes(q) ||
        (p.profile?.phone || '').toLowerCase().includes(q) ||
        (p.ghana_card_number || '').toLowerCase().includes(q) ||
        (p.profile?.city || '').toLowerCase().includes(q) ||
        (p.profile?.country || '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.providers, providerQuery, providerFilter]);

  const filteredWorks = useMemo(() => {
    return (snapshot.escrows as EscrowTransaction[]).filter((e) => {
      if (workFilter === 'all') return true;
      if (workFilter === 'in_progress') return IN_PROGRESS_STATUSES.includes(e.status);
      return e.status === workFilter;
    });
  }, [snapshot.escrows, workFilter]);

  const handleVerifyAction = async (
    prov: AdminProviderDetail,
    status: VerificationStatus
  ) => {
    setActionBusyId(prov.user_id);
    try {
      const { error } = await adminApi.updateProviderVerification(prov.user_id, status);
      if (error) {
        notify('Action Failed', error.message, 'warning');
        return;
      }
      const isVerified = status === 'verified';
      const now = isVerified ? new Date().toISOString() : null;
      setSnapshot((prev) => ({
        ...prev,
        providers: prev.providers.map((item) =>
          item.user_id === prov.user_id
            ? {
                ...item,
                verification_status: status,
                id_verified: isVerified,
                verified_at: now,
              }
            : item
        ),
      }));
      setSelectedProvider((curr) =>
        curr && curr.user_id === prov.user_id
          ? { ...curr, verification_status: status, id_verified: isVerified, verified_at: now }
          : curr
      );
      notify(
        status === 'verified'
          ? 'Provider Verified 🛡️'
          : status === 'rejected'
            ? 'Verification Rejected'
            : 'Marked Pending',
        `${prov.business_name} status updated to ${status}.`,
        status === 'verified' ? 'success' : 'info'
      );
      if (status === 'verified' || status === 'rejected') {
        triggerServerPushNotification({
          recipientUserId: prov.user_id,
          title: status === 'verified' ? 'Verified ID Approved! 🛡️' : 'ID Verification Update',
          body:
            status === 'verified'
              ? `Congratulations! ${prov.business_name} is now Ghana Card verified on QuickFix.`
              : `Your Ghana Card submission for ${prov.business_name} was rejected. Please re-submit a clear card photo.`,
          url: '/home',
          tag: `kyc-${prov.user_id}-${status}`,
        });
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleSuspend = async (prov: AdminProviderDetail) => {
    if (!prov.profile) return;
    const nextActive = !prov.profile.is_active;
    setActionBusyId(prov.user_id);
    try {
      const { error } = await adminApi.toggleAccountActive(prov.user_id, nextActive);
      if (error) {
        notify('Update Failed', error.message, 'warning');
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        providers: prev.providers.map((item) =>
          item.user_id === prov.user_id && item.profile
            ? { ...item, profile: { ...item.profile, is_active: nextActive } }
            : item
        ),
      }));
      setSelectedProvider((curr) =>
        curr && curr.user_id === prov.user_id && curr.profile
          ? { ...curr, profile: { ...curr.profile, is_active: nextActive } }
          : curr
      );
      notify(
        nextActive ? 'Account Reactivated' : 'Account Suspended',
        `${prov.business_name} is now ${nextActive ? 'active' : 'suspended'}.`,
        nextActive ? 'success' : 'warning'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleResolveDispute = async (
    esc: EscrowTransaction,
    resolution: 'released' | 'refunded'
  ) => {
    setActionBusyId(esc.id);
    try {
      const { error } = await adminApi.resolveEscrowDispute(esc.id, resolution);
      if (error) {
        notify('Resolution Failed', error.message, 'warning');
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        escrows: prev.escrows.map((e) =>
          e.id === esc.id ? { ...e, status: resolution } : e
        ),
      }));
      notify(
        'Dispute Resolved',
        resolution === 'released'
          ? `Funds released to ${esc.provider_name || 'provider'}.`
          : `Funds refunded to ${esc.seeker_name || 'client'}.`,
        'success'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRetryPaystackPayout = async (esc: EscrowTransaction) => {
    setActionBusyId(esc.id);
    try {
      const { data, error } = await escrowApi.retryProviderPayout(esc.id);
      if (error) {
        notify('Paystack Payout Error', error.message, 'warning');
        return;
      }
      if (data?.escrow) {
        setSnapshot((prev) => ({
          ...prev,
          escrows: prev.escrows.map((e) =>
            e.id === esc.id ? { ...e, ...(data.escrow as EscrowTransaction) } : e
          ),
        }));
      }
      notify(
        'Payout Transfer Triggered',
        data?.transferResult?.message || 'Paystack 98% payout processed.',
        'success'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  // Non-admin guard
  if (!isAdmin) {
    return (
      <PageTransition>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-8 border border-sky-100 dark:border-gray-800 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center mx-auto mb-4">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-black text-gray-900 dark:text-white mb-2">
              Admin Access Required
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-5">
              This portal is restricted to QuickFix administrators. Your current account role is{' '}
              <strong className="uppercase">{profile?.role || 'guest'}</strong>.
            </p>
            <button
              onClick={() => navigate('/home')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black transition"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Dashboard
            </button>
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-28 md:pb-12">
        {/* ══ ADMIN TOP HEADER ══ */}
        <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white flex items-center justify-center shadow-md shadow-sky-200/70 dark:shadow-none shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight">
                    QuickFix Admin Portal
                  </h1>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 border border-sky-200 dark:border-sky-800">
                    Control Center
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Verify provider Ghana Cards & phones, inspect provider profiles, monitor works in progress & payouts
                </p>
              </div>
            </div>

            <button
              onClick={loadSnapshot}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-sky-50 dark:bg-gray-800 hover:bg-sky-100 dark:hover:bg-gray-700 text-[#0284C7] dark:text-sky-400 text-xs font-bold border border-sky-200 dark:border-gray-700 transition self-start sm:self-center"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing…' : 'Refresh Data'}</span>
            </button>
          </div>

          {!isSupabaseConfigured() && (
            <div className="mt-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Supabase is not configured in <code>.env</code>. Connect your project and run <code>supabase/admin_portal_rls.sql</code> to load live platform records.</span>
            </div>
          )}

          {snapshot.error && (
            <div className="mt-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Database notice: {snapshot.error}. Make sure <code>supabase/admin_portal_rls.sql</code> has been executed in Supabase.</span>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="mt-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'overview' as AdminTab, label: 'Overview', icon: Sparkles },
              {
                id: 'providers' as AdminTab,
                label: `Providers (${counts.totalProviders})`,
                badge: counts.pendingProviders > 0 ? counts.pendingProviders : undefined,
                icon: Users,
              },
              {
                id: 'works' as AdminTab,
                label: `Works In Progress (${counts.inProgressWorks})`,
                badge: counts.disputedWorks > 0 ? counts.disputedWorks : undefined,
                icon: Wrench,
              },
              { id: 'financials' as AdminTab, label: 'Amounts Made', icon: Banknote },
              { id: 'requests' as AdminTab, label: `Jobs & Users (${snapshot.jobRequests.length})`, icon: Briefcase },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition ${
                    active
                      ? 'bg-[#38BDF8] text-white shadow-sm shadow-sky-200 dark:shadow-none'
                      : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-sky-50 dark:hover:bg-gray-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
                        active ? 'bg-white text-[#0284C7]' : 'bg-amber-500 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: OVERVIEW                                                  */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                icon={<Users className="w-5 h-5 text-[#0284C7]" />}
                bg="bg-sky-50 dark:bg-sky-900/30"
                label="Service Providers"
                value={String(counts.totalProviders)}
                sub={`${counts.verifiedProviders} Verified ID · ${counts.pendingProviders} Pending`}
              />
              <StatCard
                icon={<Wrench className="w-5 h-5 text-indigo-600" />}
                bg="bg-indigo-50 dark:bg-indigo-900/30"
                label="Works In Progress"
                value={String(counts.inProgressWorks)}
                sub={`${counts.disputedWorks} disputed · ${snapshot.escrows.length} total escrows`}
              />
              <StatCard
                icon={<Banknote className="w-5 h-5 text-green-600" />}
                bg="bg-green-50 dark:bg-green-900/30"
                label="Amounts Made"
                value={
                  currencyTotals.length > 0
                    ? formatMoney(currencyTotals[0].currency, currencyTotals[0].providerPayouts)
                    : '0.00'
                }
                sub={
                  currencyTotals.length > 0
                    ? `Platform fees: ${formatMoney(currencyTotals[0].currency, currencyTotals[0].platformFees)}`
                    : 'No released payouts yet'
                }
              />
              <StatCard
                icon={<Briefcase className="w-5 h-5 text-amber-600" />}
                bg="bg-amber-50 dark:bg-amber-900/30"
                label="Platform Activity"
                value={`${snapshot.jobRequests.length} Jobs`}
                sub={`${counts.totalSeekers} Seekers · ${snapshot.showcasePosts.length} Showcase Posts`}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Verification Queue */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#38BDF8]" />
                      Provider Verification Queue
                    </h2>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Review Ghana Card IDs and phone numbers
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setTab('providers');
                      setProviderFilter('needs_verification');
                    }}
                    className="text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    View all
                  </button>
                </div>

                {snapshot.providers.filter((p) => p.verification_status !== 'verified').length === 0 ? (
                  <div className="py-10 text-center bg-gray-50/70 dark:bg-gray-800/50 rounded-2xl">
                    <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
                    <p className="text-xs font-bold text-gray-700 dark:text-gray-300">All providers reviewed!</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {snapshot.providers
                      .filter((p) => p.verification_status !== 'verified')
                      .slice(0, 5)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-2xl border border-sky-100 dark:border-gray-800 bg-sky-50/30 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
                              {p.business_name}
                            </p>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                              {p.profile?.full_name} · {p.profile?.phone || 'No phone'}
                            </p>
                            <p className="text-[11px] font-mono text-[#0284C7] dark:text-sky-400 mt-0.5">
                              Ghana Card: {p.ghana_card_number || 'Not provided yet'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => setSelectedProvider(p)}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50"
                            >
                              Inspect
                            </button>
                            <button
                              disabled={actionBusyId === p.user_id}
                              onClick={() => handleVerifyAction(p, 'verified')}
                              className="px-3 py-1.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-[11px] font-black transition disabled:opacity-50"
                            >
                              Verify
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Active Works In Progress Snapshot */}
              <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-[#38BDF8]" />
                      Works In Progress
                    </h2>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Live funded jobs currently underway
                    </p>
                  </div>
                  <button
                    onClick={() => setTab('works')}
                    className="text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    Manage all
                  </button>
                </div>

                {snapshot.escrows.filter((e) => IN_PROGRESS_STATUSES.includes(e.status)).length === 0 ? (
                  <div className="py-10 text-center bg-gray-50/70 dark:bg-gray-800/50 rounded-2xl">
                    <Clock className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                    <p className="text-xs font-bold text-gray-500 dark:text-gray-400">No active funded jobs right now</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(snapshot.escrows as EscrowTransaction[])
                      .filter((e) => IN_PROGRESS_STATUSES.includes(e.status))
                      .slice(0, 5)
                      .map((e) => {
                        const badge = STAGE_BADGE[e.status] || STAGE_BADGE.pending;
                        return (
                          <div
                            key={e.id}
                            className="p-3.5 rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
                                {e.job_title || 'Service Booking'}
                              </p>
                              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                {e.seeker_name || 'Client'} → <strong>{e.provider_name || 'Provider'}</strong>
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-xs font-black text-gray-900 dark:text-white block">
                                {formatMoney(e.currency, e.total_amount)}
                              </span>
                              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: PROVIDERS DIRECTORY & ID VERIFICATION                     */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {tab === 'providers' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 border border-sky-100 dark:border-gray-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={providerQuery}
                  onChange={(e) => setProviderQuery(e.target.value)}
                  placeholder="Search business name, owner, Ghana Card (GHA-...), phone, or city..."
                  className="input-field pl-10 py-2.5 text-xs dark:bg-gray-800 dark:border-gray-700 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'needs_verification', label: 'Needs Review' },
                    { id: 'verified', label: 'Verified ID' },
                    { id: 'rejected', label: 'Rejected' },
                    { id: 'online', label: 'Online Now' },
                  ] as { id: ProviderFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setProviderFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition ${
                      providerFilter === f.id
                        ? 'bg-[#38BDF8] text-white'
                        : 'bg-sky-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredProviders.length === 0 ? (
              <div className="bg-white dark:bg-gray-900 rounded-3xl p-12 border border-dashed border-gray-200 dark:border-gray-800 text-center">
                <Users className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                <p className="text-sm font-bold text-gray-700 dark:text-gray-300">No service providers matched</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredProviders.map((prov) => {
                  const pStats = providerStatsMap.get(prov.user_id);
                  const isVerified = prov.verification_status === 'verified' && prov.id_verified;
                  const isRejected = prov.verification_status === 'rejected';
                  const isSuspended = prov.profile?.is_active === false;

                  return (
                    <div
                      key={prov.id}
                      className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-4"
                    >
                      {/* Top row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white font-black text-lg flex items-center justify-center">
                              {prov.business_name.charAt(0).toUpperCase()}
                            </div>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-900 ${
                                prov.is_online ? 'bg-green-500' : 'bg-gray-400'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="font-black text-sm text-gray-900 dark:text-white truncate">
                                {prov.business_name}
                              </h3>
                              {isSuspended && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-red-100 text-red-700">
                                  Suspended
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                              {prov.profile?.full_name || 'Owner'} · {prov.profile?.city || prov.service_area || 'Location N/A'}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black border shrink-0 ${
                            isVerified
                              ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800'
                              : isRejected
                                ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800'
                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800'
                          }`}
                        >
                          {isVerified ? <ShieldCheck className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          {isVerified ? 'Verified ID' : isRejected ? 'Rejected' : 'Pending Review'}
                        </span>
                      </div>

                      {/* Identity & Contact Credentials */}
                      <div className="rounded-2xl bg-sky-50/60 dark:bg-gray-800/70 border border-sky-100 dark:border-gray-700 p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-[#0284C7]" /> Ghana Card
                          </span>
                          <span className="font-mono font-bold text-gray-900 dark:text-white">
                            {prov.ghana_card_number || 'Not submitted'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-[#0284C7]" /> Phone
                          </span>
                          <span className="font-semibold text-gray-800 dark:text-gray-200">
                            {prov.profile?.phone || 'Not provided'}
                            {prov.phone_verified && (
                              <span className="ml-1.5 text-[10px] font-bold text-green-600 dark:text-green-400">✓</span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-[#0284C7]" /> Email
                          </span>
                          <span className="text-gray-700 dark:text-gray-300 truncate max-w-[200px]">
                            {prov.profile?.email || '—'}
                          </span>
                        </div>
                      </div>

                      {/* Quick Earnings & Jobs Metrics */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-gray-800">
                          <span className="text-[10px] text-gray-400 block">Amounts Made</span>
                          <span className="text-xs font-black text-green-600 dark:text-green-400">
                            {formatMoney(pStats?.currency || prov.currency, pStats?.earned || 0)}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-gray-800">
                          <span className="text-[10px] text-gray-400 block">In Progress</span>
                          <span className="text-xs font-black text-[#0284C7] dark:text-sky-400">
                            {pStats?.inProgressCount || 0} jobs
                          </span>
                        </div>
                        <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-gray-800">
                          <span className="text-[10px] text-gray-400 block">Rating</span>
                          <span className="text-xs font-black text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {prov.rating}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedProvider(prov)}
                          className="flex-1 py-2.5 rounded-xl bg-sky-50 dark:bg-gray-800 hover:bg-sky-100 text-[#0284C7] dark:text-sky-400 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <Eye className="w-3.5 h-3.5" /> Full Details
                        </button>
                        {!isVerified ? (
                          <button
                            type="button"
                            disabled={actionBusyId === prov.user_id}
                            onClick={() => handleVerifyAction(prov, 'verified')}
                            className="flex-1 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-black flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verify ID
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={actionBusyId === prov.user_id}
                            onClick={() => handleVerifyAction(prov, 'rejected')}
                            className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-xs font-bold transition disabled:opacity-50"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: WORKS IN PROGRESS & ESCROW TRANSACTIONS                   */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {tab === 'works' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'pending', label: 'Awaiting 70% Deposit' },
                  { id: 'released', label: 'Completed & Paid' },
                  { id: 'disputed', label: 'Disputed' },
                  { id: 'all', label: 'All Escrows' },
                ] as { id: WorkFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setWorkFilter(f.id)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition ${
                    workFilter === f.id
                      ? 'bg-[#38BDF8] text-white'
                      : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-sky-100 dark:border-gray-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredWorks.length === 0 ? (
              <div className="bg-white dark:bg-gray-900 rounded-3xl p-12 border border-dashed border-gray-200 dark:border-gray-800 text-center">
                <Wrench className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                <p className="text-sm font-bold text-gray-700 dark:text-gray-300">No jobs in this filter</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredWorks.map((esc) => {
                  const badge = STAGE_BADGE[esc.status] || STAGE_BADGE.pending;
                  return (
                    <div
                      key={esc.id}
                      className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-black text-sm text-gray-900 dark:text-white">
                              {esc.job_title || 'Service Escrow Job'}
                            </h3>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Client: <strong>{esc.seeker_name || esc.seeker_id.slice(0, 8)}</strong> → Provider:{' '}
                            <strong>{esc.provider_name || esc.provider_id.slice(0, 8)}</strong>
                          </p>
                        </div>

                        <div className="sm:text-right">
                          <span className="text-base font-black text-gray-900 dark:text-white block">
                            {formatMoney(esc.currency, esc.total_amount)}
                          </span>
                          <span className="text-[10px] text-gray-400">Created {fmtDate(esc.created_at)}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-sky-50/60 dark:bg-gray-800">
                          <span className="text-[10px] text-gray-400 block">70% Deposit</span>
                          <span className="font-bold text-[#0284C7] dark:text-sky-400">
                            {formatMoney(esc.currency, esc.deposit_70_amount)}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-sky-50/60 dark:bg-gray-800">
                          <span className="text-[10px] text-gray-400 block">30% Balance</span>
                          <span className="font-bold text-gray-700 dark:text-gray-300">
                            {formatMoney(esc.currency, esc.balance_30_amount)}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-green-50/70 dark:bg-green-900/20">
                          <span className="text-[10px] text-gray-400 block">Provider Payout (98%)</span>
                          <span className="font-bold text-green-700 dark:text-green-400">
                            {formatMoney(esc.currency, esc.provider_payout_amount)}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-900/20">
                          <span className="text-[10px] text-gray-400 block">Platform Fee (2%)</span>
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {formatMoney(esc.currency, esc.platform_fee_amount)}
                          </span>
                        </div>
                      </div>

                      {/* Completion Proof Photos if submitted */}
                      {esc.completion_photo_urls && esc.completion_photo_urls.length > 0 && (
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1.5">
                            Completion Proof Photos
                          </span>
                          <div className="flex items-center gap-2 overflow-x-auto">
                            {esc.completion_photo_urls.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setZoomImageUrl(url)}
                                className="w-16 h-16 rounded-xl overflow-hidden border border-sky-100 dark:border-gray-700 shrink-0"
                              >
                                <img src={url} alt={`Proof ${idx + 1}`} className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Paystack Transfer Status / Trigger Payout */}
                      {['seeker_approved', 'balance_paid', 'released'].includes(esc.status) && (
                        <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[11px] text-gray-500 dark:text-gray-400">
                            Paystack 98% Transfer:{' '}
                            <strong
                              className={
                                esc.payout_transfer_status === 'success'
                                  ? 'text-green-600 dark:text-green-400'
                                  : esc.payout_transfer_status === 'queued'
                                    ? 'text-[#0284C7] dark:text-sky-400'
                                    : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {esc.payout_transfer_status || 'pending'}
                            </strong>
                            {esc.payout_transfer_code && ` · ${esc.payout_transfer_code}`}
                          </span>
                          {esc.payout_transfer_status !== 'success' && (
                            <button
                              type="button"
                              disabled={actionBusyId === esc.id}
                              onClick={() => handleRetryPaystackPayout(esc)}
                              className="px-3 py-1.5 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-[11px] font-black transition disabled:opacity-50"
                            >
                              Trigger 98% Paystack Payout
                            </button>
                          )}
                        </div>
                      )}

                      {/* Dispute resolution actions */}
                      {esc.status === 'disputed' && (
                        <div className="pt-2 border-t border-red-100 dark:border-red-900/40 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-red-600 dark:text-red-400">
                            Dispute Mediation Required
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              disabled={actionBusyId === esc.id}
                              onClick={() => handleResolveDispute(esc, 'refunded')}
                              className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-xs font-bold text-gray-700 dark:text-gray-200"
                            >
                              Refund Client
                            </button>
                            <button
                              disabled={actionBusyId === esc.id}
                              onClick={() => handleResolveDispute(esc, 'released')}
                              className="px-3 py-1.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-black"
                            >
                              Release to Provider
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* TAB 4: AMOUNTS MADE & PAYMENT LEDGER                             */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {tab === 'financials' && (
          <div className="space-y-6">
            {/* Multi-currency revenue breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {currencyTotals.length === 0 ? (
                <div className="col-span-full bg-white dark:bg-gray-900 rounded-3xl p-10 border border-dashed border-gray-200 dark:border-gray-800 text-center">
                  <Banknote className="w-9 h-9 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                  <p className="text-sm font-bold text-gray-700 dark:text-gray-300">No financial transactions recorded yet</p>
                </div>
              ) : (
                currencyTotals.map((ct) => (
                  <div
                    key={ct.currency}
                    className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                        {ct.currency} Ledger
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300">
                        2% Fee Model
                      </span>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-gray-500 dark:text-gray-400">Gross Job Volume</span>
                        <span className="font-extrabold text-gray-900 dark:text-white">
                          {formatMoney(ct.currency, ct.grossVolume)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500 dark:text-gray-400">Paid to Providers (98%)</span>
                        <span className="font-black text-green-600 dark:text-green-400">
                          {formatMoney(ct.currency, ct.providerPayouts)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500 dark:text-gray-400">Platform Commission (2%)</span>
                        <span className="font-black text-[#0284C7] dark:text-sky-400">
                          {formatMoney(ct.currency, ct.platformFees)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                        <span className="text-gray-500 dark:text-gray-400">Held In Active Escrow</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {formatMoney(ct.currency, ct.activeEscrowValue)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Provider Earnings Breakdown Table */}
            <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
              <h2 className="font-black text-sm text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#38BDF8]" />
                Amounts Made by Provider
              </h2>
              {snapshot.providers.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">No providers available.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase tracking-wider text-gray-400">
                        <th className="pb-2.5 pr-4">Provider</th>
                        <th className="pb-2.5 pr-4">ID Status</th>
                        <th className="pb-2.5 pr-4">Completed Jobs</th>
                        <th className="pb-2.5 pr-4">Active Escrow</th>
                        <th className="pb-2.5 text-right">Total Earned (98%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                      {snapshot.providers.map((p) => {
                        const st = providerStatsMap.get(p.user_id);
                        return (
                          <tr key={p.id} className="hover:bg-sky-50/30 dark:hover:bg-gray-800/40">
                            <td className="py-3 pr-4">
                              <button
                                onClick={() => setSelectedProvider(p)}
                                className="font-bold text-gray-900 dark:text-white hover:text-[#0284C7] text-left"
                              >
                                {p.business_name}
                              </button>
                              <span className="block text-[10px] text-gray-400">{p.profile?.full_name}</span>
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  p.verification_status === 'verified' && p.id_verified
                                    ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                }`}
                              >
                                {p.verification_status === 'verified' && p.id_verified ? 'Verified' : p.verification_status}
                              </span>
                            </td>
                            <td className="py-3 pr-4 font-semibold text-gray-700 dark:text-gray-300">
                              {st?.completedCount ?? p.jobs_completed}
                            </td>
                            <td className="py-3 pr-4 font-semibold text-[#0284C7] dark:text-sky-400">
                              {formatMoney(st?.currency || p.currency, st?.inProgressAmount || 0)}
                            </td>
                            <td className="py-3 text-right font-black text-green-600 dark:text-green-400">
                              {formatMoney(st?.currency || p.currency, st?.earned || 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Paystack Payment Records */}
            <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
              <h2 className="font-black text-sm text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#38BDF8]" />
                Recent Paystack Transactions ({snapshot.payments.length})
              </h2>
              {snapshot.payments.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">No Paystack payments recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {snapshot.payments.slice(0, 25).map((pay: any) => (
                    <div
                      key={pay.id}
                      className="p-3 rounded-2xl bg-gray-50/70 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 dark:text-white truncate">
                          {pay.job_title || 'Service Payment'} ({pay.payment_type === '70_deposit' ? '70% Deposit' : '30% Balance'})
                        </p>
                        <p className="text-[10px] text-gray-400 font-mono">
                          Ref: {pay.paystack_reference} · {(pay.method || 'card').replace('_', ' ')} · {fmtDate(pay.created_at)}
                        </p>
                      </div>
                      <span className="font-black text-green-600 dark:text-green-400 shrink-0">
                        {formatMoney(pay.currency || 'GHS', Number(pay.amount || 0))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════ */}
        {/* TAB 5: JOB REQUESTS & PLATFORM USERS                             */}
        {/* ════════════════════════════════════════════════════════════════ */}
        {tab === 'requests' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
              <h2 className="font-black text-sm text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#38BDF8]" />
                Client Job Requests ({snapshot.jobRequests.length})
              </h2>
              {snapshot.jobRequests.length === 0 ? (
                <p className="text-xs text-gray-400 py-8 text-center">No job requests posted yet.</p>
              ) : (
                <div className="space-y-3">
                  {snapshot.jobRequests.map((req: any) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-xs text-gray-900 dark:text-white">
                            {req.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400">
                            {req.status}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {CAT_LABEL_MAP.get(req.category_id) || req.category_id || 'General'}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                          {[req.location_city, req.location_country].filter(Boolean).join(', ') || 'Location flexible'} ·{' '}
                          {req.quotes_count || 0} quotes · {fmtDate(req.created_at)}
                        </p>
                      </div>
                      {req.budget != null && (
                        <span className="text-xs font-black text-green-600 dark:text-green-400 shrink-0">
                          Budget: {formatMoney(req.currency || 'GHS', Number(req.budget))}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* FULL PROVIDER DETAIL INSPECTOR MODAL                               */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {selectedProvider && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedProvider(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              className="relative w-full sm:max-w-2xl max-h-[92dvh] flex flex-col bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-100 dark:border-gray-800 overflow-hidden"
            >
              {/* Header */}
              <div className="shrink-0 px-5 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <div className="min-w-0">
                  <h2 className="font-black text-base text-gray-900 dark:text-white truncate">
                    {selectedProvider.business_name}
                  </h2>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Owner: {selectedProvider.profile?.full_name || 'Unknown'} · Joined {fmtDate(selectedProvider.created_at)}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedProvider(null)}
                  className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
                {/* Identity Verification Details */}
                <div className="rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-900/15 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-[#0284C7]" />
                      Identity & Ghana Card Details
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        selectedProvider.verification_status === 'verified' && selectedProvider.id_verified
                          ? 'bg-green-100 text-green-700'
                          : selectedProvider.verification_status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {selectedProvider.verification_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-white dark:bg-gray-800 rounded-xl p-3 border border-sky-100 dark:border-gray-700">
                      <span className="text-[10px] text-gray-400 block">Ghana Card Number</span>
                      <span className="font-mono font-black text-gray-900 dark:text-white">
                        {selectedProvider.ghana_card_number || 'Not provided'}
                      </span>
                      {(selectedProvider.kyc_firstnames || selectedProvider.kyc_surname) && (
                        <span className="block text-[10px] text-gray-500 mt-0.5">
                          Holder: {[selectedProvider.kyc_firstnames, selectedProvider.kyc_surname].filter(Boolean).join(' ')}
                        </span>
                      )}
                    </div>
                    <div className="bg-white dark:bg-gray-800 rounded-xl p-3 border border-sky-100 dark:border-gray-700">
                      <span className="text-[10px] text-gray-400 block">
                        Phone / MoMo {selectedProvider.momo_network ? `(${selectedProvider.momo_network.toUpperCase()})` : ''}
                      </span>
                      <span className="font-bold text-gray-900 dark:text-white">
                        {selectedProvider.profile?.phone || 'Not provided'}{' '}
                        {selectedProvider.phone_verified && (
                          <span className="text-green-600 text-[10px]">(Verified)</span>
                        )}
                      </span>
                      {selectedProvider.momo_registered_name && (
                        <span
                          className={`block text-[10px] font-bold mt-0.5 ${
                            selectedProvider.kyc_name_matches_momo ? 'text-green-600' : 'text-amber-600'
                          }`}
                        >
                          MoMo Name: {selectedProvider.momo_registered_name}{' '}
                          {selectedProvider.kyc_name_matches_momo ? '✓ Matches Card' : '⚠ Check Name Match'}
                        </span>
                      )}
                    </div>
                  </div>

                  {selectedProvider.ghana_card_image_url && (
                    <div>
                      <span className="text-[10px] font-bold text-gray-500 uppercase block mb-1.5">
                        Uploaded Ghana Card Photo (Private Vault)
                      </span>
                      {loadingCardImage ? (
                        <div className="h-32 rounded-2xl border border-sky-200 dark:border-gray-700 bg-white/70 dark:bg-gray-800 flex items-center justify-center text-xs text-gray-500">
                          Generating secure signed preview…
                        </div>
                      ) : selectedProviderCardUrl ? (
                        <button
                          type="button"
                          onClick={() => setZoomImageUrl(selectedProviderCardUrl)}
                          className="rounded-2xl overflow-hidden border border-sky-200 dark:border-gray-700 max-h-44 block"
                        >
                          <img
                            src={selectedProviderCardUrl}
                            alt="Ghana Card Document"
                            className="max-h-44 w-auto object-cover"
                          />
                        </button>
                      ) : (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">
                          Unable to generate signed preview (ensure private bucket migration is applied).
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusyId === selectedProvider.user_id}
                      onClick={() => handleVerifyAction(selectedProvider, 'verified')}
                      className="px-4 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-black flex items-center gap-1.5 transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Verify ID
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === selectedProvider.user_id}
                      onClick={() => handleVerifyAction(selectedProvider, 'rejected')}
                      className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 transition disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject Verification
                    </button>
                    {selectedProvider.profile && (
                      <button
                        type="button"
                        disabled={actionBusyId === selectedProvider.user_id}
                        onClick={() => handleToggleSuspend(selectedProvider)}
                        className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 transition ml-auto"
                      >
                        {selectedProvider.profile.is_active ? (
                          <>
                            <Ban className="w-3.5 h-3.5 text-red-500" /> Suspend Account
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-green-600" /> Reactivate Account
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Business Profile & Contact Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800 space-y-1.5">
                    <p className="text-[10px] font-black uppercase text-gray-400">Contact & Location</p>
                    <p className="flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
                      <Mail className="w-3.5 h-3.5 text-gray-400" /> {selectedProvider.profile?.email || '—'}
                    </p>
                    <p className="flex items-center gap-1.5 text-gray-800 dark:text-gray-200">
                      <MapPin className="w-3.5 h-3.5 text-gray-400" />{' '}
                      {[selectedProvider.profile?.city, selectedProvider.profile?.country].filter(Boolean).join(', ') || '—'}
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Areas: {selectedProvider.service_area || 'Not specified'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800 space-y-1.5">
                    <p className="text-[10px] font-black uppercase text-gray-400">Pricing & Trades</p>
                    <p className="font-extrabold text-[#0284C7] dark:text-sky-400">
                      Base Rate: {formatMoney(selectedProvider.currency, selectedProvider.base_price)} ({selectedProvider.pricing_model})
                    </p>
                    <p className="text-gray-700 dark:text-gray-300">
                      Rating: ★ {selectedProvider.rating} ({selectedProvider.reviews_count} reviews)
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Trades: {selectedProvider.categories.length > 0 ? selectedProvider.categories.map((c) => CAT_LABEL_MAP.get(c) || c).join(', ') : 'General'}
                    </p>
                  </div>
                </div>

                {selectedProvider.bio && (
                  <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800 text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                    <span className="text-[10px] font-black uppercase text-gray-400 block mb-1">Bio</span>
                    {selectedProvider.bio}
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/15 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                  <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 block">
                    Paystack Payout Account (98% Settlement)
                  </span>
                  {selectedProvider.payout_account_number ? (
                    <p className="text-gray-800 dark:text-gray-200 font-semibold">
                      {selectedProvider.payout_bank_name || selectedProvider.payout_bank_code} ·{' '}
                      <span className="font-mono">{selectedProvider.payout_account_number}</span> ({selectedProvider.payout_account_name})
                    </p>
                  ) : (
                    <p className="text-amber-700 dark:text-amber-400 text-[11px]">
                      Provider has not saved a Bank or Mobile Money payout account yet.
                    </p>
                  )}
                </div>

                {/* Provider Jobs & Earnings */}
                {(() => {
                  const st = providerStatsMap.get(selectedProvider.user_id);
                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          Provider Jobs & Earnings ({st?.escrows.length || 0})
                        </h3>
                        <span className="text-xs font-black text-green-600 dark:text-green-400">
                          Earned: {formatMoney(st?.currency || selectedProvider.currency, st?.earned || 0)}
                        </span>
                      </div>
                      {!st || st.escrows.length === 0 ? (
                        <p className="text-xs text-gray-400 py-4 text-center bg-gray-50 dark:bg-gray-800 rounded-2xl">
                          No escrow jobs recorded for this provider yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {st.escrows.map((e) => {
                            const b = STAGE_BADGE[e.status] || STAGE_BADGE.pending;
                            return (
                              <div
                                key={e.id}
                                className="p-3 rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 dark:text-white truncate">
                                    {e.job_title || 'Service Job'}
                                  </p>
                                  <p className="text-[10px] text-gray-400">
                                    Client: {e.seeker_name || 'Client'} · {fmtDate(e.created_at)}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-black text-gray-900 dark:text-white block">
                                    {formatMoney(e.currency, e.total_amount)}
                                  </span>
                                  <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold border ${b.cls}`}>
                                    {b.label}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Image Zoom Lightbox */}
      <AnimatePresence>
        {zoomImageUrl && (
          <div
            onClick={() => setZoomImageUrl(null)}
            className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4"
          >
            <button
              onClick={() => setZoomImageUrl(null)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomImageUrl}
              alt="Full preview"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}

function StatCard({
  icon,
  bg,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  bg: string;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 sm:p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
      <div className={`w-10 h-10 rounded-2xl ${bg} flex items-center justify-center mb-3`}>
        {icon}
      </div>
      <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-lg sm:text-xl font-black text-gray-900 dark:text-white mt-0.5 truncate">{value}</p>
      <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 truncate">{sub}</p>
    </div>
  );
}
