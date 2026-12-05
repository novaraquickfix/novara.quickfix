import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Shield, ClipboardList, CheckCircle2, Clock, FileText, Inbox, Loader2 } from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { useAuthStore } from '../../store/authStore';
import EscrowStatusCard from '../../components/escrow/EscrowStatusCard';
import EscrowFlowModal from '../../components/escrow/EscrowFlowModal';
import InitiateEscrowModal from '../../components/escrow/InitiateEscrowModal';
import type { EscrowTransaction } from '../../types/escrow';
import { api, escrowApi, isSupabaseConfigured, isValidUuid } from '../../lib/supabase';

interface Booking {
  id: string;
  title: string;
  counterpart: string;
  counterpartId?: string;
  date: string;
  tab: 'active' | 'quotes' | 'completed';
  escrow?: EscrowTransaction;
}

interface QuoteItem {
  id: string;
  jobRequestId: string;
  providerId: string;
  seekerId?: string;
  title: string;
  counterpart: string;
  date: string;
  amount: number;
  currency: string;
  duration?: string;
  proposal?: string;
}

export default function BookingsScreen() {
  const navigate = useNavigate();
  const { profile } = useAuthStore();
  const [tab, setTab] = useState<'active' | 'quotes' | 'completed'>('active');
  const [showNewEscrow, setShowNewEscrow] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const isProvider = profile?.role === 'provider';

  const currency = profile?.currency || 'GHS';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [payEscrowModalTx, setPayEscrowModalTx] = useState<EscrowTransaction | null>(null);

  // Load real escrow records and quotes from Supabase if configured
  useEffect(() => {
    async function loadData() {
      if (!profile?.id || !isSupabaseConfigured()) return;
      setIsLoading(true);
      try {
        const [escRes, quoteRes] = await Promise.all([
          escrowApi.getMyEscrows(profile.id),
          api.getQuotesForUser(profile.id, isProvider),
        ]);

        if (escRes.data && !escRes.error) {
          const loadedBookings: Booking[] = escRes.data.map((tx: EscrowTransaction) => {
            const isCompleted = tx.status === 'released' || tx.status === 'refunded';
            return {
              id: tx.id,
              title: tx.job_title || 'Service Job',
              counterpart: isProvider ? (tx.seeker_name || 'Client') : (tx.provider_name || 'Provider'),
              counterpartId: isProvider ? tx.seeker_id : tx.provider_id,
              date: new Date(tx.created_at).toLocaleDateString(),
              tab: isCompleted ? 'completed' : 'active',
              escrow: tx,
            };
          });
          setBookings(loadedBookings);
        }

        if (quoteRes.data && !quoteRes.error) {
          const loadedQuotes: QuoteItem[] = (quoteRes.data as any[]).map((q) => {
            const jobReq = Array.isArray(q.job_request) ? q.job_request[0] : q.job_request;
            const prov = Array.isArray(q.provider) ? q.provider[0] : q.provider;
            return {
              id: q.id,
              jobRequestId: q.job_request_id,
              providerId: q.provider_id,
              seekerId: jobReq?.seeker_id,
              title: jobReq?.title || 'Service Request',
              counterpart: isProvider ? 'Awaiting Client' : (prov?.full_name || 'Service Provider'),
              date: new Date(q.created_at).toLocaleDateString(),
              amount: Number(q.amount) || 0,
              currency: q.currency || currency,
              duration: q.estimated_duration,
              proposal: q.proposal,
            };
          });
          setQuotes(loadedQuotes);
        }
      } catch (err) {
        console.warn('Failed to load bookings/quotes:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [profile?.id, isProvider, currency]);

  const handleAcceptQuote = async (q: QuoteItem) => {
    if (!profile?.id) return;
    setAcceptingQuoteId(q.id);
    try {
      let createdTx: EscrowTransaction | null = null;
      if (isSupabaseConfigured() && isValidUuid(profile.id) && isValidUuid(q.providerId)) {
        const { data } = await escrowApi.create({
          job_request_id: isValidUuid(q.jobRequestId) ? q.jobRequestId : undefined,
          seeker_id: profile.id,
          provider_id: q.providerId,
          total_amount: q.amount,
          currency: q.currency,
          status: 'pending',
          job_title: q.title,
          provider_name: q.counterpart,
          seeker_name: profile.full_name || 'Seeker',
        });
        if (data) createdTx = data as EscrowTransaction;
        await api.acceptQuote(q.id, q.jobRequestId);
      }

      const fallbackTx: EscrowTransaction = createdTx || {
        id: `esc-${Date.now()}`,
        job_request_id: q.jobRequestId,
        seeker_id: profile.id,
        provider_id: q.providerId,
        total_amount: q.amount,
        currency: q.currency,
        deposit_70_amount: Number((q.amount * 0.7).toFixed(2)),
        balance_30_amount: Number((q.amount * 0.3).toFixed(2)),
        platform_fee_amount: Number((q.amount * 0.02).toFixed(2)),
        provider_payout_amount: Number((q.amount * 0.98).toFixed(2)),
        status: 'pending',
        job_title: q.title,
        provider_name: q.counterpart,
        seeker_name: profile.full_name || 'You',
        created_at: new Date().toISOString(),
      };

      setQuotes((prev) => prev.filter((item) => item.id !== q.id));
      handleNewEscrowCreated(fallbackTx);
      setTab('active');
      setPayEscrowModalTx(fallbackTx);
    } finally {
      setAcceptingQuoteId(null);
    }
  };

  const handleEscrowUpdate = (bookingId: string, tx: EscrowTransaction) => {
    setBookings(prev =>
      prev.map(b => b.id === bookingId ? {
        ...b,
        tab: (tx.status === 'released' || tx.status === 'refunded') ? 'completed' : 'active',
        escrow: tx,
      } : b)
    );
  };

  const handleNewEscrowCreated = (tx: EscrowTransaction) => {
    setBookings(prev => [
      {
        id: tx.id,
        title: tx.job_title || 'New Job',
        counterpart: isProvider ? (tx.seeker_name || 'Client') : (tx.provider_name || 'Provider'),
        date: 'Just now',
        tab: 'active',
        escrow: tx,
      },
      ...prev,
    ]);
    if (!isProvider && tx.status === 'pending') {
      setPayEscrowModalTx(tx);
    }
  };

  const activeList = bookings.filter(b => b.tab === 'active');
  const completedList = bookings.filter(b => b.tab === 'completed');

  return (
    <PageTransition>
      <div className="pb-24 md:pb-8 max-w-4xl mx-auto px-4 sm:px-6 pt-5">

        {/* Page header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">
              {isProvider ? 'Client Job Orders' : 'My Service Bookings'}
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Track jobs, quotes and escrow payments</p>
          </div>
          {!isProvider && (
            <button
              onClick={() => setShowNewEscrow(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#38BDF8] text-white text-xs font-bold hover:bg-[#0EA5E9] shadow-md shadow-sky-200 dark:shadow-sky-900 transition"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Escrow</span>
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex border-b border-sky-100 dark:border-gray-800 gap-6 mb-6">
          {(['active', 'quotes', 'completed'] as const).map(t => {
            const counts = { active: activeList.length, quotes: quotes.length, completed: completedList.length };
            const labels = { active: 'Active Orders', quotes: 'Quotes', completed: 'Past History' };
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`pb-3 text-xs font-bold transition-all relative ${tab === t ? 'text-[#0284C7]' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
                  }`}
              >
                {labels[t]} ({counts[t]})
                {tab === t && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#38BDF8] rounded-full" />}
              </button>
            );
          })}
        </div>

        {/* ── ACTIVE ORDERS ── */}
        {tab === 'active' && (
          <div className="space-y-5">
            {activeList.length === 0 && (
              <EmptyState
                icon={<ClipboardList className="w-10 h-10 text-gray-300 dark:text-gray-600" />}
                label="No active orders"
                sub="When you agree on a job and start an escrow, it will appear here."
              />
            )}
            {activeList.map(b => (
              <BookingCard
                key={b.id}
                booking={b}
                isProvider={isProvider}
                currency={currency}
                onChat={() =>
                  navigate('/messages', {
                    state: {
                      recipientId: b.counterpartId,
                      recipientName: b.counterpart,
                      jobTitle: b.title,
                      escrow: b.escrow,
                    },
                  })
                }
                onEscrowChange={tx => handleEscrowUpdate(b.id, tx)}
                onStartEscrow={() => setShowNewEscrow(true)}
              />
            ))}
          </div>
        )}

        {/* ── QUOTES ── */}
        {tab === 'quotes' && (
          <div className="space-y-4">
            {quotes.length === 0 && (
              <EmptyState
                icon={<FileText className="w-10 h-10 text-gray-300 dark:text-gray-600" />}
                label="No pending quotes"
                sub="Quotes from service providers will appear here once submitted."
              />
            )}
            {quotes.map(q => (
              <div key={q.id} className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 dark:bg-amber-900/20 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800 mb-1.5">
                      <Clock className="w-3 h-3" /> Quote Pending {q.duration ? `· ${q.duration}` : ''}
                    </span>
                    <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">{q.title}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{q.counterpart}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="text-sm font-extrabold text-[#0284C7]">{q.currency} {q.amount.toLocaleString()}</span>
                    <span className="block text-[11px] text-gray-400 dark:text-gray-500">{q.date}</span>
                  </div>
                </div>
                {q.proposal && (
                  <p className="text-xs text-gray-600 dark:text-gray-400 bg-sky-50/40 dark:bg-gray-800/60 rounded-xl p-3 mb-3 leading-relaxed">
                    {q.proposal}
                  </p>
                )}
                <div className="pt-3 border-t border-sky-50 dark:border-gray-800 flex items-center justify-between gap-3">
                  <button
                    onClick={() =>
                      navigate('/messages', {
                        state: {
                          recipientId: isProvider ? q.seekerId : q.providerId,
                          recipientName: q.counterpart,
                          jobTitle: q.title,
                        },
                      })
                    }
                    className="flex items-center gap-1.5 text-xs font-bold text-[#0284C7] hover:underline"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Chat
                  </button>
                  {!isProvider && (
                    <button
                      onClick={() => handleAcceptQuote(q)}
                      disabled={acceptingQuoteId === q.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold shadow-sm transition disabled:opacity-60"
                    >
                      {acceptingQuoteId === q.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      Accept & Pay 70% Escrow
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── COMPLETED ── */}
        {tab === 'completed' && (
          <div className="space-y-5">
            {completedList.length === 0 && (
              <EmptyState
                icon={<Inbox className="w-10 h-10 text-gray-300 dark:text-gray-600" />}
                label="No completed jobs"
                sub="Jobs that have been completed and paid out will appear in your history here."
              />
            )}
            {completedList.map(b => (
              <BookingCard
                key={b.id}
                booking={b}
                isProvider={isProvider}
                currency={currency}
                onChat={() =>
                  navigate('/messages', {
                    state: {
                      recipientId: b.counterpartId,
                      recipientName: b.counterpart,
                      jobTitle: b.title,
                      escrow: b.escrow,
                    },
                  })
                }
                onEscrowChange={tx => handleEscrowUpdate(b.id, tx)}
                isCompleted
              />
            ))}
          </div>
        )}
      </div>

      <InitiateEscrowModal
        isOpen={showNewEscrow}
        onClose={() => setShowNewEscrow(false)}
        onEscrowCreated={handleNewEscrowCreated}
        currency={currency}
      />

      {payEscrowModalTx && (
        <EscrowFlowModal
          isOpen={!!payEscrowModalTx}
          onClose={() => setPayEscrowModalTx(null)}
          transaction={payEscrowModalTx}
          mode={isProvider ? 'provider' : 'seeker'}
          seekerEmail={profile?.email}
          autoPay70
          onStatusChange={(updated) => {
            setPayEscrowModalTx(updated);
            handleEscrowUpdate(updated.id, updated);
          }}
        />
      )}
    </PageTransition>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function BookingCard({
  booking, isProvider, currency, onChat, onEscrowChange, onStartEscrow, isCompleted,
}: {
  booking: Booking;
  isProvider: boolean;
  currency: string;
  onChat: () => void;
  onEscrowChange: (tx: EscrowTransaction) => void;
  onStartEscrow?: () => void;
  isCompleted?: boolean;
}) {
  const escrow = booking.escrow;
  const statusColor = isCompleted
    ? 'text-green-700 bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800'
    : 'text-sky-700 bg-sky-50 border-sky-200 dark:bg-sky-900/20 dark:border-sky-800';

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-sky-100 dark:border-gray-800 shadow-sm overflow-hidden">
      {/* Card body */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0 flex-1">
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border mb-1.5 ${statusColor}`}>
              {isCompleted ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
              {isCompleted ? 'Completed' : 'Active'}
            </span>
            <h3 className="font-extrabold text-sm text-gray-900 dark:text-white leading-snug">{booking.title}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{booking.counterpart}</p>
          </div>
          <div className="text-right flex-shrink-0">
            {escrow && (
              <span className="text-sm font-extrabold text-[#0284C7]">
                {escrow.currency || currency} {escrow.total_amount.toLocaleString()}
              </span>
            )}
            <span className="block text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">{booking.date}</span>
          </div>
        </div>

        {/* Escrow status */}
        {escrow && (
          <EscrowStatusCard
            transaction={escrow}
            mode={isProvider ? 'provider' : 'seeker'}
            onStatusChange={onEscrowChange}
          />
        )}
      </div>

      {/* Footer actions */}
      <div className="px-5 pb-4 flex items-center gap-4">
        <button
          onClick={onChat}
          className="flex items-center gap-1.5 text-xs font-bold text-[#0284C7] hover:underline"
        >
          <MessageSquare className="w-3.5 h-3.5" /> Direct Chat
        </button>
        {!escrow && !isProvider && onStartEscrow && (
          <button
            onClick={onStartEscrow}
            className="flex items-center gap-1.5 text-xs font-bold text-sky-500 hover:underline"
          >
            <Shield className="w-3.5 h-3.5" /> Pay Safely
          </button>
        )}
      </div>
    </div>
  );
}

function EmptyState({ icon, label, sub }: { icon: React.ReactNode; label: string; sub: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center gap-3 bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-200 dark:border-gray-800 px-6">
      <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center">
        {icon}
      </div>
      <h3 className="font-bold text-sm text-gray-700 dark:text-gray-300">{label}</h3>
      <p className="text-xs text-gray-400 dark:text-gray-500 max-w-xs">{sub}</p>
    </div>
  );
}
