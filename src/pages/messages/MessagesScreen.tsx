import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Send, Phone, ArrowLeft, Shield, MessageSquare, Search,
  Plus, Receipt, PhoneCall, PhoneMissed, Loader2, ImagePlus,
  Check, CheckCheck, CalendarCheck, Clock, CheckCircle2,
  XCircle, Banknote, BellRing,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { PageTransition } from '../../components/ui/Transitions';
import { useAuthStore, PENDING_CHAT_KEY } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import EscrowStatusCard from '../../components/escrow/EscrowStatusCard';
import EscrowFlowModal from '../../components/escrow/EscrowFlowModal';
import InitiateEscrowModal from '../../components/escrow/InitiateEscrowModal';
import QuickBookModal from '../../components/messages/QuickBookModal';
import DepositAlertModal from '../../components/messages/DepositAlertModal';
import PaymentHistoryCard from '../../components/payment/PaymentHistoryCard';
import type { EscrowTransaction } from '../../types/escrow';
import type { PaymentRecord, CallRecord, PaymentMethod } from '../../types/payment';
import {
  encodeBookingMessage,
  parseBookingMessage,
  getBookingMessagePreview,
  formatMoney,
  type BookingProposalPayload,
  type BookingConfirmedPayload,
  type BookingDeclinedPayload,
} from '../../lib/bookingChat';
import {
  supabase,
  isSupabaseConfigured,
  isValidUuid,
  makeConversationId,
  messagesApi,
  escrowApi,
  paymentApi,
  uploadChatMediaFile,
  type DbMessageRecord,
} from '../../lib/supabase';

export interface ChatMessage {
  id: string;
  sender: 'me' | 'other' | 'system';
  text: string;
  mediaUrl?: string;
  time: string;
  type?:
    | 'text'
    | 'image'
    | 'escrow_created'
    | 'escrow_complete'
    | 'payment'
    | 'call'
    | 'booking_proposal'
    | 'booking_confirmed'
    | 'booking_declined'
    | 'deposit_paid_alert';
  status?: 'sending' | 'sent' | 'delivered' | 'read';
}

export interface Conversation {
  id: string;
  recipientId: string;
  recipientName: string;
  role: 'seeker' | 'provider';
  jobTitle?: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  isOnline: boolean;
  escrow?: EscrowTransaction;
  messages: ChatMessage[];
  paymentRecords: PaymentRecord[];
  callRecords: CallRecord[];
}

function fmtMsgTime(iso?: string): string {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

function dbMsgToChat(m: DbMessageRecord, myId: string): ChatMessage {
  const isSystem = m.message_type === 'system';
  const text = m.content || '';
  let type: ChatMessage['type'] = m.message_type === 'image' ? 'image' : 'text';
  if (isSystem) {
    const bookingEvt = parseBookingMessage(text);
    if (bookingEvt) {
      type = bookingEvt.kind;
    } else if (text.includes('💳')) type = 'payment';
    else if (text.includes('📞')) type = 'call';
    else if (text.includes('🔒')) type = 'escrow_created';
  }
  const isMe = m.sender_id === myId;
  const status: ChatMessage['status'] = m.is_read ? 'read' : 'delivered';
  return {
    id: m.id,
    sender: isSystem ? 'system' : isMe ? 'me' : 'other',
    text,
    mediaUrl: m.media_url || undefined,
    time: fmtMsgTime(m.created_at),
    type,
    status: isMe ? status : undefined,
  };
}

export default function MessagesScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuthStore();
  const isProvider = profile?.role === 'provider';
  const myId = profile?.id || '';
  const bottomRef = useRef<HTMLDivElement>(null);

  const navState = useMemo(() => {
    const routeState = location.state as {
      recipientId?: string;
      recipientName?: string;
      jobTitle?: string;
      escrow?: EscrowTransaction;
    } | null;
    if (routeState?.recipientId || routeState?.recipientName) return routeState;
    try {
      const raw = localStorage.getItem(PENDING_CHAT_KEY);
      if (!raw) return null;
      localStorage.removeItem(PENDING_CHAT_KEY);
      const parsed = JSON.parse(raw);
      if (!parsed?.ts || Date.now() - parsed.ts > 15 * 60 * 1000) return null;
      return parsed.state || null;
    } catch {
      return null;
    }
  }, [location.state]);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'escrow' | 'unread'>('all');
  const [inputMsg, setInputMsg] = useState('');
  const [showEscrowModal, setShowEscrowModal] = useState(false);
  const [showQuickBookModal, setShowQuickBookModal] = useState(false);
  const [depositAlertProposal, setDepositAlertProposal] = useState<BookingConfirmedPayload | null>(null);
  const [autoPayEscrowTx, setAutoPayEscrowTx] = useState<EscrowTransaction | null>(null);
  const [showActivityPanel, setShowActivityPanel] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const alertedProposalsRef = useRef<Set<string>>(new Set());
  const notifiedDepositsRef = useRef<Set<string>>(new Set());
  const setInActiveChat = useUiStore((s) => s.setInActiveChat);
  const notify = useUiStore((s) => s.notify);

  useEffect(() => {
    setInActiveChat(!!selectedId);
    return () => setInActiveChat(false);
  }, [selectedId, setInActiveChat]);

  const handlePhotoAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedId) return;
    e.target.value = '';
    setUploadingMedia(true);
    try {
      const mediaUrl = await uploadChatMediaFile(selectedId, file);
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const optimisticId = `local-img-${Date.now()}`;
      const newMsg: ChatMessage = {
        id: optimisticId,
        sender: 'me',
        text: '📷 Photo',
        mediaUrl,
        time,
        type: 'image',
        status: 'sent', // Initially marked once
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedId
            ? { ...c, lastMessage: '📷 Photo', lastMessageTime: time, messages: [...c.messages, newMsg] }
            : c
        )
      );
      if (isSupabaseConfigured() && isValidUuid(myId)) {
        const { data } = await messagesApi.sendMessage({
          conversation_id: selectedId,
          sender_id: myId,
          message_type: 'image',
          content: '📷 Photo',
          media_url: mediaUrl,
        });
        if (data?.id) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === selectedId
                ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === optimisticId
                      ? { ...m, id: data.id, status: data.is_read ? 'read' : 'delivered' }
                      : m
                  ),
                }
                : c
            )
          );
        }
      } else {
        // Transition to twice (delivered) in demo mode
        setTimeout(() => {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === selectedId
                ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === optimisticId ? { ...m, status: 'delivered' } : m
                  ),
                }
                : c
            )
          );
        }, 1200);
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  // ─── Load real conversations, escrows, and payment records from Supabase ───
  const loadInbox = useCallback(async () => {
    if (!isSupabaseConfigured() || !isValidUuid(myId)) return;
    setLoadingInbox(true);
    try {
      const [msgRes, escRes, payRes] = await Promise.all([
        messagesApi.getMessagesForUser(myId),
        escrowApi.getMyEscrows(myId),
        paymentApi.getMyPayments(myId),
      ]);

      const dbMsgs = (msgRes.data || []) as DbMessageRecord[];
      const dbEscrows = (escRes.data || []) as EscrowTransaction[];
      const dbPayments = (payRes.data || []) as any[];

      // Map escrows by conversation key
      const escrowByConv = new Map<string, EscrowTransaction>();
      for (const esc of dbEscrows) {
        if (esc.seeker_id && esc.provider_id) {
          const cid = makeConversationId(esc.seeker_id, esc.provider_id);
          if (!escrowByConv.has(cid)) escrowByConv.set(cid, esc);
        }
      }

      // Group messages by conversation_id
      const msgMap = new Map<string, DbMessageRecord[]>();
      for (const m of dbMsgs) {
        const list = msgMap.get(m.conversation_id) || [];
        list.push(m);
        msgMap.set(m.conversation_id, list);
      }

      // Collect all conversation IDs (from messages + escrows)
      const allConvIds = new Set<string>([...msgMap.keys(), ...escrowByConv.keys()]);

      // Resolve other participant IDs
      const otherIds = new Set<string>();
      for (const cid of allConvIds) {
        const parts = cid.split('__');
        const other = parts.find((p) => p !== myId);
        if (other && isValidUuid(other)) otherIds.add(other);
      }

      const { data: profiles } = await messagesApi.getProfilesByIds([...otherIds]);
      const nameById = new Map<string, { full_name: string; role: 'seeker' | 'provider' }>();
      for (const p of (profiles || []) as any[]) {
        nameById.set(p.id, { full_name: p.full_name, role: p.role });
      }

      const built: Conversation[] = [];
      for (const cid of allConvIds) {
        const parts = cid.split('__');
        const otherId = parts.find((p) => p !== myId) || '';
        const esc = escrowByConv.get(cid);
        const prof = nameById.get(otherId);
        const rawMsgs = msgMap.get(cid) || [];
        const chatMsgs = rawMsgs.map((m) => dbMsgToChat(m, myId));
        const last = chatMsgs[chatMsgs.length - 1];

        const fallbackName = esc
          ? esc.seeker_id === myId
            ? esc.provider_name || 'Service Provider'
            : esc.seeker_name || 'Client'
          : (isProvider ? 'Client' : 'Service Provider');

        const convPayments: PaymentRecord[] = dbPayments
          .filter((p) => p.conversation_id === cid || (esc && p.escrow_id === esc.id))
          .map((p) => ({
            id: p.id,
            conversationId: cid,
            escrowId: p.escrow_id || esc?.id || '',
            seekerId: p.seeker_id || '',
            amount: Number(p.amount),
            currency: p.currency || profile?.currency || 'GHS',
            paystackReference: p.paystack_reference,
            paystackStatus: p.paystack_status || 'success',
            paymentType: p.payment_type || '70_deposit',
            method: p.method || 'card',
            jobTitle: p.job_title || esc?.job_title || 'Service Job',
            createdAt: p.created_at,
          }));

        built.push({
          id: cid,
          recipientId: otherId,
          recipientName: prof?.full_name || fallbackName,
          role: prof?.role || (isProvider ? 'seeker' : 'provider'),
          jobTitle: esc?.job_title || 'Service Discussion',
          lastMessage: last?.text || (esc ? `Escrow: ${esc.status.replace('_', ' ')}` : 'Conversation started'),
          lastMessageTime: last?.time || fmtMsgTime(esc?.created_at),
          unreadCount: 0,
          isOnline: true,
          escrow: esc,
          messages: chatMsgs,
          paymentRecords: convPayments,
          callRecords: [],
        });
      }

      setConversations((prev) => {
        // Preserve any unsaved local-only conversations from navState, and protect real recipientNames
        const byId = new Map(built.map((c) => [c.id, c]));
        for (const existing of prev) {
          if (!byId.has(existing.id)) {
            byId.set(existing.id, existing);
          } else {
            const b = byId.get(existing.id)!;
            const realName = (existing.recipientName && existing.recipientName !== 'QuickFix User' && existing.recipientName !== 'Service Provider')
              ? existing.recipientName
              : b.recipientName;
            byId.set(existing.id, {
              ...b,
              recipientName: realName,
              jobTitle: existing.jobTitle || b.jobTitle,
              escrow: existing.escrow || b.escrow,
            });
          }
        }
        return [...byId.values()];
      });
    } catch (err) {
      console.warn('Failed to load inbox:', err);
    } finally {
      setLoadingInbox(false);
    }
  }, [myId, isProvider]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  // ─── Handle incoming route state (from ProviderProfile, Bookings, or Home) ───
  useEffect(() => {
    if (!navState?.recipientName && !navState?.recipientId) return;

    const targetConvId =
      isValidUuid(myId) && isValidUuid(navState.recipientId)
        ? makeConversationId(myId, navState.recipientId!)
        : null;

    const realName = navState.recipientName || 'Service Provider';

    setConversations((prev) => {
      const existing = prev.find(
        (c) =>
          (targetConvId && c.id === targetConvId) ||
          (navState.recipientName &&
            c.recipientName.toLowerCase() === navState.recipientName.toLowerCase())
      );

      if (existing) {
        setSelectedId(existing.id);
        return prev.map((c) =>
          c.id === existing.id
            ? {
              ...c,
              recipientName: (realName !== 'QuickFix User' && realName !== 'Service Provider') ? realName : c.recipientName,
              jobTitle: navState.jobTitle || c.jobTitle,
              escrow: navState.escrow || c.escrow,
            }
            : c
        );
      }

      const newId = targetConvId || `conv-${Date.now()}`;
      const newConv: Conversation = {
        id: newId,
        recipientId: navState.recipientId || `rec-${Date.now()}`,
        recipientName: realName,
        role: isProvider ? 'seeker' : 'provider',
        jobTitle: navState.jobTitle || 'Service Request',
        lastMessage: 'Conversation started',
        lastMessageTime: 'Just now',
        unreadCount: 0,
        isOnline: true,
        escrow: navState.escrow,
        messages: [],
        paymentRecords: [],
        callRecords: [],
      };
      setSelectedId(newId);
      return [newConv, ...prev];
    });
  }, [navState, myId, isProvider]);

  // ─── Supabase Realtime subscriptions for live messages & escrow updates ──────
  useEffect(() => {
    if (!isSupabaseConfigured() || !isValidUuid(myId)) return;

    const channel = supabase
      .channel(`inbox-${myId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new as DbMessageRecord;
          if (!row.conversation_id?.includes(myId)) return;
          const chatMsg = dbMsgToChat(row, myId);

          if (row.sender_id !== myId) {
            const bookingEvt = parseBookingMessage(row.content);
            if (bookingEvt?.kind === 'booking_proposal') {
              notify(
                'New Booking Request',
                `${bookingEvt.seekerName} proposed ${formatMoney(bookingEvt.currency, bookingEvt.amount)} — tap to confirm`,
                'info'
              );
            } else if (bookingEvt?.kind === 'booking_confirmed') {
              notify(
                'Booking Confirmed! 🎉',
                `${bookingEvt.providerName} confirmed! Pay your 70% deposit (${formatMoney(bookingEvt.currency, bookingEvt.deposit70)}).`,
                'success'
              );
              if (
                row.conversation_id === selectedId &&
                !alertedProposalsRef.current.has(bookingEvt.proposalId)
              ) {
                alertedProposalsRef.current.add(bookingEvt.proposalId);
                setDepositAlertProposal(bookingEvt);
              }
            } else if (bookingEvt?.kind === 'booking_declined') {
              notify(
                'Booking Needs Adjustment',
                `Proposal for ${formatMoney(bookingEvt.currency, bookingEvt.amount)} was declined.`,
                'warning'
              );
            } else if (bookingEvt?.kind === 'deposit_paid_alert') {
              notify(
                '70% Deposit Received! 🔔',
                `${bookingEvt.seekerName} paid ${formatMoney(bookingEvt.currency, bookingEvt.deposit70)} into Escrow. Work can start!`,
                'success'
              );
            }
          }

          setConversations((prev) => {
            const exists = prev.some((c) => c.id === row.conversation_id);
            if (!exists) {
              // Refresh inbox to resolve new sender profile
              loadInbox();
              return prev;
            }
            return prev.map((c) => {
              if (c.id !== row.conversation_id) return c;
              // Deduplicate if already added optimistically
              if (c.messages.some((m) => m.id === chatMsg.id)) return c;
              if (
                row.sender_id === myId &&
                c.messages.some((m) => m.id.startsWith('local-') && m.text === chatMsg.text)
              ) {
                return {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id.startsWith('local-') && m.text === chatMsg.text ? chatMsg : m
                  ),
                };
              }
              return {
                ...c,
                lastMessage: chatMsg.text,
                lastMessageTime: chatMsg.time,
                unreadCount: c.id === selectedId ? 0 : c.unreadCount + 1,
                messages: [...c.messages, chatMsg],
              };
            });
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new as DbMessageRecord;
          if (!row.conversation_id?.includes(myId)) return;
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== row.conversation_id) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === row.id
                    ? { ...m, status: row.is_read ? 'read' : 'delivered' }
                    : m
                ),
              };
            })
          );
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escrow_transactions' },
        (payload) => {
          const esc = payload.new as EscrowTransaction;
          if (!esc || (esc.seeker_id !== myId && esc.provider_id !== myId)) return;
          const cid = makeConversationId(esc.seeker_id, esc.provider_id);
          if (esc.status === 'deposit_paid' && esc.provider_id === myId) {
            notify(
              '70% Deposit Secured 🔔',
              `${esc.seeker_name || 'Client'} funded ${formatMoney(esc.currency, esc.deposit_70_amount)}. You can start work now!`,
              'success'
            );
          }
          setConversations((prev) =>
            prev.map((c) => (c.id === cid ? { ...c, escrow: esc } : c))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [myId, selectedId, loadInbox, notify]);

  const activeConv = conversations.find((c) => c.id === selectedId) || null;

  // Derive booking proposal statuses for the active chat
  const bookingState = useMemo(() => {
    if (!activeConv) {
      return {
        confirmedIds: new Set<string>(),
        declinedIds: new Set<string>(),
        latestProposal: null as BookingProposalPayload | null,
        latestConfirmed: null as BookingConfirmedPayload | null,
        hasDepositPaid: false,
      };
    }
    const confirmedIds = new Set<string>();
    const declinedIds = new Set<string>();
    let latestProposal: BookingProposalPayload | null = null;
    let latestConfirmed: BookingConfirmedPayload | null = null;
    let hasDepositPaid = !!(activeConv.escrow && activeConv.escrow.status !== 'pending');

    for (const msg of activeConv.messages) {
      const evt = parseBookingMessage(msg.text);
      if (!evt) continue;
      if (evt.kind === 'booking_proposal') latestProposal = evt;
      else if (evt.kind === 'booking_confirmed') {
        confirmedIds.add(evt.proposalId);
        latestConfirmed = evt;
      } else if (evt.kind === 'booking_declined') {
        declinedIds.add(evt.proposalId);
      } else if (evt.kind === 'deposit_paid_alert') {
        hasDepositPaid = true;
      }
    }
    return { confirmedIds, declinedIds, latestProposal, latestConfirmed, hasDepositPaid };
  }, [activeConv]);

  // Trigger 70% Deposit Alert modal automatically when provider confirms and seeker hasn't paid yet
  useEffect(() => {
    if (!activeConv || !bookingState.latestConfirmed || bookingState.hasDepositPaid) return;
    const confirmed = bookingState.latestConfirmed;
    const isBookingSeeker = confirmed.seekerId === myId || (!isProvider && confirmed.providerId !== myId);
    if (!isBookingSeeker) return;
    if (alertedProposalsRef.current.has(confirmed.proposalId)) return;

    alertedProposalsRef.current.add(confirmed.proposalId);
    setDepositAlertProposal(confirmed);
  }, [activeConv, bookingState.latestConfirmed, bookingState.hasDepositPaid, myId, isProvider]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages]);

  // ─── Mark messages as read when opening conversation ────────────────────────
  useEffect(() => {
    if (!selectedId || !isSupabaseConfigured() || !isValidUuid(myId)) return;
    messagesApi.markConversationAsRead(selectedId, myId);
  }, [selectedId, myId, activeConv?.messages.length]);

  // ─── Message helpers ───────────────────────────────────────────────────────

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text || !selectedId) return;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const optimisticId = `local-${Date.now()}`;
    const newMsg: ChatMessage = { id: optimisticId, sender: 'me', text, time, status: 'sent' };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedId
          ? { ...c, lastMessage: text, lastMessageTime: time, messages: [...c.messages, newMsg] }
          : c
      )
    );
    setInputMsg('');

    if (isSupabaseConfigured() && isValidUuid(myId)) {
      const { data } = await messagesApi.sendMessage({
        conversation_id: selectedId,
        sender_id: myId,
        message_type: 'text',
        content: text,
      });
      if (data?.id) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedId
              ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === optimisticId
                    ? { ...m, id: data.id, status: data.is_read ? 'read' : 'delivered' }
                    : m
                ),
              }
              : c
          )
        );
      }
    } else {
      // Simulate delivered status in offline / demo mode after 1s
      setTimeout(() => {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedId
              ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === optimisticId ? { ...m, status: 'delivered' } : m
                ),
              }
              : c
          )
        );
      }, 1000);
    }
  };

  const addSystemMsg = async (convId: string, text: string, type?: ChatMessage['type']) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const optimisticId = `local-sys-${Date.now()}`;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? {
            ...c,
            lastMessage: text,
            lastMessageTime: time,
            messages: [...c.messages, { id: optimisticId, sender: 'system', text, time, type }],
          }
          : c
      )
    );

    if (isSupabaseConfigured() && isValidUuid(myId)) {
      await messagesApi.sendMessage({
        conversation_id: convId,
        sender_id: myId,
        message_type: 'system',
        content: text,
      });
    }
  };

  // ─── Booking & Escrow flow handlers ────────────────────────────────────────

  const handleSendBookingProposal = async (jobTitle: string, amount: number) => {
    if (!selectedId || !activeConv) return;
    const currency = profile?.currency || 'GHS';
    const deposit70 = Number((amount * 0.7).toFixed(2));
    const balance30 = Number((amount * 0.3).toFixed(2));
    const payout = Number((amount * 0.98).toFixed(2));

    const proposal: BookingProposalPayload = {
      kind: 'booking_proposal',
      proposalId: `prop-${Date.now()}`,
      jobTitle,
      amount,
      currency,
      deposit70,
      balance30,
      payout,
      seekerId: myId || 'seeker-local',
      providerId: activeConv.recipientId,
      seekerName: profile?.full_name || 'Client',
      providerName: activeConv.recipientName,
    };

    await addSystemMsg(selectedId, encodeBookingMessage(proposal), 'booking_proposal');
    notify(
      'Booking Request Sent',
      `Waiting for ${activeConv.recipientName} to confirm ${formatMoney(currency, amount)}.`,
      'info'
    );

    // In offline / demo mode (non-UUID counterpart), simulate provider confirming after 2.2s
    const isLiveTwoParty =
      isSupabaseConfigured() && isValidUuid(myId) && isValidUuid(activeConv.recipientId);
    if (!isLiveTwoParty) {
      const targetConvId = selectedId;
      setTimeout(() => {
        handleProviderConfirmBooking(proposal, targetConvId);
      }, 2200);
    }
  };

  const handleProviderConfirmBooking = async (
    proposal: BookingProposalPayload,
    convIdOverride?: string
  ) => {
    const targetConvId = convIdOverride || selectedId;
    if (!targetConvId) return;

    const confirmed: BookingConfirmedPayload = {
      kind: 'booking_confirmed',
      proposalId: proposal.proposalId,
      jobTitle: proposal.jobTitle,
      amount: proposal.amount,
      currency: proposal.currency,
      deposit70: proposal.deposit70,
      balance30: proposal.balance30,
      payout: proposal.payout,
      seekerId: proposal.seekerId,
      providerId: proposal.providerId,
      seekerName: proposal.seekerName,
      providerName: proposal.providerName,
    };

    await addSystemMsg(targetConvId, encodeBookingMessage(confirmed), 'booking_confirmed');

    if (convIdOverride) {
      // Demo mode confirmation arrived for current user (seeker)
      if (!alertedProposalsRef.current.has(confirmed.proposalId)) {
        alertedProposalsRef.current.add(confirmed.proposalId);
        setDepositAlertProposal(confirmed);
      }
      notify(
        'Booking Confirmed! 🎉',
        `${proposal.providerName} confirmed! Pay your 70% deposit (${formatMoney(proposal.currency, proposal.deposit70)}).`,
        'success'
      );
    } else {
      notify(
        'Booking Confirmed',
        `${proposal.seekerName} has been alerted to pay the 70% deposit (${formatMoney(proposal.currency, proposal.deposit70)}).`,
        'success'
      );
    }
  };

  const handleProviderDeclineBooking = async (proposal: BookingProposalPayload) => {
    if (!selectedId) return;
    const declined: BookingDeclinedPayload = {
      kind: 'booking_declined',
      proposalId: proposal.proposalId,
      jobTitle: proposal.jobTitle,
      amount: proposal.amount,
      currency: proposal.currency,
    };
    await addSystemMsg(selectedId, encodeBookingMessage(declined), 'booking_declined');
    notify('Proposal Declined', 'You asked the client to adjust the booking amount.', 'info');
  };

  const handlePayConfirmedDeposit = async (confirmed: BookingConfirmedPayload) => {
    if (!selectedId || !activeConv) return;
    setDepositAlertProposal(null);

    if (activeConv.escrow && activeConv.escrow.status === 'pending') {
      setAutoPayEscrowTx(activeConv.escrow);
      return;
    }

    let createdTx: EscrowTransaction | null = null;
    if (isSupabaseConfigured() && isValidUuid(myId) && isValidUuid(activeConv.recipientId)) {
      const { data, error } = await escrowApi.create({
        seeker_id: myId,
        provider_id: activeConv.recipientId,
        total_amount: confirmed.amount,
        currency: confirmed.currency,
        status: 'pending',
        job_title: confirmed.jobTitle,
        provider_name: confirmed.providerName || activeConv.recipientName,
        seeker_name: profile?.full_name || confirmed.seekerName || 'Client',
      });
      if (!error && data) {
        createdTx = data as EscrowTransaction;
      }
    }

    const tx: EscrowTransaction = createdTx || {
      id: `esc-${Date.now()}`,
      seeker_id: myId || confirmed.seekerId,
      provider_id: activeConv.recipientId,
      total_amount: confirmed.amount,
      currency: confirmed.currency,
      deposit_70_amount: confirmed.deposit70,
      balance_30_amount: confirmed.balance30,
      platform_fee_amount: Number((confirmed.amount * 0.02).toFixed(2)),
      provider_payout_amount: confirmed.payout,
      status: 'pending',
      job_title: confirmed.jobTitle,
      provider_name: confirmed.providerName || activeConv.recipientName,
      seeker_name: profile?.full_name || confirmed.seekerName || 'Client',
      created_at: new Date().toISOString(),
    };

    setConversations((prev) =>
      prev.map((c) => (c.id === selectedId ? { ...c, escrow: tx } : c))
    );
    setAutoPayEscrowTx(tx);
  };

  const handleProviderStartWork = async (tx: EscrowTransaction) => {
    const startedAt = new Date().toISOString();
    if (isSupabaseConfigured() && isValidUuid(tx.id)) {
      await escrowApi.updateStatus(tx.id, 'work_in_progress', { work_started_at: startedAt });
    }
    handleEscrowStatusChange({ ...tx, status: 'work_in_progress', work_started_at: startedAt });
    notify('Work Started 🔧', `${tx.seeker_name || 'Client'} has been notified that you started work.`, 'success');
  };

  // ─── Escrow handlers ───────────────────────────────────────────────────────

  const handleEscrowCreated = (tx: EscrowTransaction) => {
    if (!selectedId) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === selectedId ? { ...c, escrow: tx } : c))
    );
    addSystemMsg(
      selectedId,
      `🔒 Escrow agreement started for "${tx.job_title}". Deposit of ${tx.currency} ${tx.deposit_70_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} requested.`,
      'escrow_created'
    );
    if (!isProvider && tx.status === 'pending') {
      setAutoPayEscrowTx(tx);
    }
  };

  const handleEscrowStatusChange = (tx: EscrowTransaction) => {
    if (!selectedId) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === selectedId ? { ...c, escrow: tx } : c))
    );

    if (tx.status === 'deposit_paid') {
      if (!notifiedDepositsRef.current.has(tx.id)) {
        notifiedDepositsRef.current.add(tx.id);
        const alertPayload = encodeBookingMessage({
          kind: 'deposit_paid_alert',
          escrowId: tx.id,
          jobTitle: tx.job_title || activeConv?.jobTitle || 'Service Job',
          amount: tx.total_amount,
          deposit70: tx.deposit_70_amount,
          currency: tx.currency,
          seekerId: tx.seeker_id,
          providerId: tx.provider_id,
          seekerName: tx.seeker_name || profile?.full_name || 'Client',
          providerName: tx.provider_name || activeConv?.recipientName || 'Service Provider',
        });
        addSystemMsg(selectedId, alertPayload, 'deposit_paid_alert');
        notify(
          'Provider Notified! 🔔',
          `${tx.provider_name || activeConv?.recipientName || 'The provider'} has been notified of your 70% deposit.`,
          'success'
        );
      }
      return;
    }

    const statusMessages: Partial<Record<string, string>> = {
      work_in_progress: `🔧 Work on the job has officially started.`,
      completion_uploaded: `📸 Completion proof photos submitted. Waiting for review.`,
      seeker_approved: `👍 Job approved! Releasing payment...`,
      released: `💚 Payment of ${tx.currency} ${tx.provider_payout_amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })} released to provider. Job complete!`,
      disputed: `⚠️ A dispute has been filed. QuickFix support will mediate within 24 hours.`,
    };
    const msg = statusMessages[tx.status];
    if (msg) addSystemMsg(selectedId, msg);
  };

  // ─── Payment record handler ────────────────────────────────────────────────

  const handlePaymentRecorded = (
    reference: string,
    method: PaymentMethod,
    type: '70_deposit' | '30_balance'
  ) => {
    if (!selectedId || !activeConv?.escrow) return;
    const record: PaymentRecord = {
      id: `pay-${Date.now()}`,
      conversationId: selectedId,
      escrowId: activeConv.escrow.id,
      seekerId: profile?.id || 'unknown',
      amount: type === '70_deposit' ? activeConv.escrow.deposit_70_amount : activeConv.escrow.balance_30_amount,
      currency: activeConv.escrow.currency,
      paystackReference: reference,
      paystackStatus: 'success',
      paymentType: type,
      method,
      jobTitle: activeConv.escrow.job_title || activeConv.jobTitle || 'Service Job',
      createdAt: new Date().toISOString(),
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedId
          ? { ...c, paymentRecords: [record, ...(c.paymentRecords || [])] }
          : c
      )
    );
    addSystemMsg(
      selectedId,
      `💳 Payment of ${record.currency} ${record.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })} (${type === '70_deposit' ? '70% deposit' : '30% balance'}) confirmed via ${method.replace('_', ' ')}. Ref: ${reference.slice(-10)}`,
      'payment'
    );
    setShowActivityPanel(true);
  };

  // ─── Call record handler ───────────────────────────────────────────────────

  const handleCall = () => {
    if (!selectedId || !activeConv) return;
    const record: CallRecord = {
      id: `call-${Date.now()}`,
      conversationId: selectedId,
      initiatedBy: 'me',
      recipientName: activeConv.recipientName,
      status: 'initiated',
      timestamp: new Date().toISOString(),
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedId
          ? { ...c, callRecords: [record, ...(c.callRecords || [])] }
          : c
      )
    );
    addSystemMsg(
      selectedId,
      `📞 You initiated a call with ${activeConv.recipientName}. Call logged for reference.`,
      'call'
    );
  };

  // ─── Filters ───────────────────────────────────────────────────────────────

  const filteredConversations = conversations.filter((c) => {
    const previewMsg = getBookingMessagePreview(c.lastMessage).toLowerCase();
    const matchesSearch =
      c.recipientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.jobTitle && c.jobTitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
      previewMsg.includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'escrow') return !!c.escrow;
    if (filter === 'unread') return c.unreadCount > 0;
    return true;
  });

  const totalActivity = (activeConv?.paymentRecords?.length || 0) + (activeConv?.callRecords?.length || 0);

  return (
    <PageTransition>
      <div
        className={
          selectedId
            ? 'fixed inset-0 z-40 md:static md:max-w-6xl md:mx-auto md:px-6 md:pt-4 md:pb-6 md:h-[calc(100vh-4.5rem)] h-[100dvh]'
            : 'max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-6 h-[calc(100vh-4.5rem)]'
        }
      >
        <div
          className={`bg-white dark:bg-gray-900 border-sky-100 dark:border-gray-800 shadow-sm h-full overflow-hidden flex flex-col md:flex-row ${selectedId ? 'md:rounded-3xl md:border' : 'rounded-3xl border'
            }`}
        >

          {/* ══ LEFT PANE: CONVERSATION LIST ══ */}
          <div
            className={`w-full md:w-80 lg:w-96 flex flex-col border-r border-sky-50 dark:border-gray-800 h-full ${selectedId ? 'hidden md:flex' : 'flex'
              }`}
          >
            <div className="p-4 border-b border-sky-50 dark:border-gray-800">
              <div className="flex items-center justify-between mb-3">
                <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                  Messages
                  {conversations.length > 0 && (
                    <span className="text-xs font-bold text-[#0284C7] bg-sky-50 dark:bg-sky-900/30 px-2 py-0.5 rounded-full border border-sky-100 dark:border-sky-800">
                      {conversations.length}
                    </span>
                  )}
                </h1>
                <button
                  onClick={() => navigate('/search')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] hover:underline"
                  title="Find a fixer to chat"
                >
                  <Plus className="w-3.5 h-3.5" /> New Chat
                </button>
              </div>

              <div className="relative mb-3">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search chats or trades..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-800 dark:text-gray-200 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30"
                />
              </div>

              <div className="flex gap-2">
                {(['all', 'escrow', 'unread'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold capitalize transition ${filter === f
                      ? 'bg-[#38BDF8] text-white shadow-xs'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200'
                      }`}
                  >
                    {f === 'escrow' ? 'Escrow' : f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-sky-50 dark:divide-gray-800/60">
              {loadingInbox && conversations.length === 0 && (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 text-[#38BDF8] animate-spin" />
                </div>
              )}

              {!loadingInbox && filteredConversations.length === 0 && (
                <div className="py-16 px-6 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mx-auto mb-3">
                    <MessageSquare className="w-6 h-6 text-[#38BDF8]" />
                  </div>
                  <h3 className="font-bold text-sm text-gray-800 dark:text-gray-200 mb-1">
                    {searchQuery ? 'No matching chats' : 'No conversations yet'}
                  </h3>
                  <p className="text-xs text-gray-400 dark:text-gray-500 max-w-xs mx-auto mb-4">
                    {searchQuery
                      ? 'Try adjusting your search terms.'
                      : 'When you message a service provider or receive job queries, chats appear here.'}
                  </p>
                  {!searchQuery && (
                    <button
                      onClick={() => navigate('/search')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold shadow-md shadow-sky-200 transition"
                    >
                      <Search className="w-3.5 h-3.5" /> Find Service Fixers
                    </button>
                  )}
                </div>
              )}

              {filteredConversations.map((c) => {
                const isSelected = c.id === selectedId;
                const initial = c.recipientName.charAt(0).toUpperCase();
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedId(c.id);
                      setConversations((prev) =>
                        prev.map((item) => (item.id === c.id ? { ...item, unreadCount: 0 } : item))
                      );
                    }}
                    className={`w-full p-4 flex items-start gap-3 text-left transition ${isSelected
                      ? 'bg-sky-50/70 dark:bg-sky-900/20 border-l-4 border-[#38BDF8]'
                      : 'hover:bg-gray-50 dark:hover:bg-gray-800/40'
                      }`}
                  >
                    <div className="relative shrink-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white font-black text-base flex items-center justify-center shadow-xs">
                        {initial}
                      </div>
                      {c.isOnline && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-gray-900" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <h4 className="font-bold text-xs text-gray-900 dark:text-white truncate">{c.recipientName}</h4>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 shrink-0">{c.lastMessageTime}</span>
                      </div>

                      {c.jobTitle && (
                        <span className="inline-block text-[10px] font-semibold text-[#0284C7] dark:text-sky-400 truncate mb-1">
                          {c.jobTitle}
                        </span>
                      )}

                      <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 leading-snug">
                        {c.messages.length > 0 && c.messages[c.messages.length - 1].sender === 'me' && (
                          <span className="shrink-0 inline-flex items-center">
                            {c.messages[c.messages.length - 1].status === 'read' ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] stroke-[2.5]" />
                            ) : c.messages[c.messages.length - 1].status === 'delivered' ? (
                              <CheckCheck className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" />
                            )}
                          </span>
                        )}
                        <span className="truncate">{getBookingMessagePreview(c.lastMessage)}</span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                        {c.escrow && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800">
                            <Shield className="w-2.5 h-2.5" /> Escrow
                          </span>
                        )}
                        {c.paymentRecords?.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                            <Receipt className="w-2.5 h-2.5" /> {c.paymentRecords.length} paid
                          </span>
                        )}
                        {c.unreadCount > 0 && (
                          <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-black bg-[#38BDF8] text-white">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ══ RIGHT PANE: ACTIVE CHAT VIEW ══ */}
          <div
            className={`flex-1 flex flex-col h-full bg-sky-50/20 dark:bg-gray-900/50 ${selectedId ? 'flex' : 'hidden md:flex'
              }`}
          >
            {activeConv ? (
              <>
                <div className="bg-white dark:bg-gray-900 p-4 border-b border-sky-100 dark:border-gray-800 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setSelectedId(null)}
                      className="md:hidden w-8 h-8 rounded-xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center text-gray-700 dark:text-gray-300 hover:bg-sky-100 transition"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <div className="relative">
                      <div className="w-10 h-10 rounded-2xl bg-[#38BDF8] text-white flex items-center justify-center text-base font-bold shadow-xs">
                        {activeConv.recipientName.charAt(0).toUpperCase()}
                      </div>
                      {activeConv.isOnline && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-gray-900" />
                      )}
                    </div>

                    <div>
                      <h2 className="font-extrabold text-sm text-gray-900 dark:text-white leading-tight">
                        {activeConv.recipientName}
                      </h2>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {activeConv.jobTitle || 'Active Discussion'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isProvider && !activeConv.escrow && (() => {
                      const latestProp = bookingState.latestProposal;
                      const hasPendingProp =
                        latestProp &&
                        !bookingState.confirmedIds.has(latestProp.proposalId) &&
                        !bookingState.declinedIds.has(latestProp.proposalId);

                      if (!bookingState.hasDepositPaid && bookingState.latestConfirmed) {
                        return (
                          <button
                            onClick={() => setDepositAlertProposal(bookingState.latestConfirmed)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold shadow-sm shadow-green-200 dark:shadow-none transition"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Pay 70%</span>
                          </button>
                        );
                      }
                      if (hasPendingProp) {
                        return (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                            <Clock className="w-3 h-3" />
                            <span className="hidden sm:inline">Waiting Confirm</span>
                            <span className="sm:hidden">Pending</span>
                          </span>
                        );
                      }
                      return (
                        <button
                          onClick={() => setShowQuickBookModal(true)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-sm shadow-sky-200 dark:shadow-none transition active:scale-95"
                        >
                          <CalendarCheck className="w-3.5 h-3.5" />
                          <span>Book</span>
                        </button>
                      );
                    })()}

                    {totalActivity > 0 && (
                      <button
                        onClick={() => setShowActivityPanel((p) => !p)}
                        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${showActivityPanel
                          ? 'bg-[#0284C7] text-white'
                          : 'bg-sky-50 dark:bg-gray-800 text-[#0284C7] dark:text-sky-400'
                          }`}
                        title="Payment & call activity"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Activity</span>
                        <span className="ml-0.5 text-[9px] font-black">{totalActivity}</span>
                      </button>
                    )}

                    <button
                      onClick={handleCall}
                      className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-gray-800 text-[#0284C7] dark:text-sky-400 flex items-center justify-center hover:bg-sky-100 transition"
                      title="Call"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {activeConv.escrow && (
                  <div className="p-3 bg-white dark:bg-gray-900 border-b border-sky-100 dark:border-gray-800 shrink-0">
                    <EscrowStatusCard
                      transaction={activeConv.escrow}
                      mode={isProvider ? 'provider' : 'seeker'}
                      onStatusChange={handleEscrowStatusChange}
                      onPaymentRecorded={handlePaymentRecorded}
                      seekerEmail={profile?.email}
                      compact
                    />
                  </div>
                )}

                {showActivityPanel && totalActivity > 0 && (
                  <div className="bg-white dark:bg-gray-900 border-b border-sky-100 dark:border-gray-800 shrink-0 max-h-56 overflow-y-auto">
                    <div className="px-4 pt-3 pb-1 flex items-center justify-between">
                      <p className="text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Payment & Call Activity
                      </p>
                      <button
                        onClick={() => setShowActivityPanel(false)}
                        className="text-[10px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="px-3 pb-3 space-y-2">
                      {(activeConv.paymentRecords || []).map((r) => (
                        <PaymentHistoryCard key={r.id} record={r} />
                      ))}
                      {(activeConv.callRecords || []).map((r) => (
                        <div
                          key={r.id}
                          className="bg-white dark:bg-gray-800 rounded-2xl border border-sky-50 dark:border-gray-700 p-3 flex items-center gap-3"
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${r.status === 'missed'
                              ? 'bg-red-50 dark:bg-red-900/30 text-red-500'
                              : 'bg-sky-50 dark:bg-sky-900/30 text-[#0284C7]'
                              }`}
                          >
                            {r.status === 'missed' ? (
                              <PhoneMissed className="w-4 h-4" />
                            ) : (
                              <PhoneCall className="w-4 h-4" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-gray-900 dark:text-white">
                              {r.initiatedBy === 'me'
                                ? `Call to ${r.recipientName}`
                                : `Incoming from ${r.recipientName}`}
                            </p>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400">
                              {r.status} ·{' '}
                              {new Date(r.timestamp).toLocaleString('en-NG', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {activeConv.messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                      <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center mb-3">
                        <MessageSquare className="w-6 h-6 text-[#38BDF8]" />
                      </div>
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-200">Start the conversation</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 max-w-xs mt-1">
                        Discuss job details, agree on the fee, then tap <strong>Book</strong> to enter the agreed amount and lock it safely with Escrow.
                      </p>
                      {!isProvider && !activeConv.escrow && (
                        <button
                          type="button"
                          onClick={() => setShowQuickBookModal(true)}
                          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-md shadow-sky-200/70 dark:shadow-none transition"
                        >
                          <CalendarCheck className="w-4 h-4" />
                          Book {activeConv.recipientName}
                        </button>
                      )}
                    </div>
                  )}

                  {activeConv.messages.map((m) => {
                    if (m.sender === 'system') {
                      const bookingEvt = parseBookingMessage(m.text);

                      if (bookingEvt?.kind === 'booking_proposal') {
                        const isConfirmed = bookingState.confirmedIds.has(bookingEvt.proposalId);
                        const isDeclined = bookingState.declinedIds.has(bookingEvt.proposalId);
                        const iAmSeeker =
                          bookingEvt.seekerId === myId ||
                          (!isProvider && bookingEvt.providerId !== myId);

                        return (
                          <div key={m.id} className="flex justify-center my-2.5">
                            <div
                              className={`w-full max-w-sm rounded-3xl border p-4 shadow-xs transition ${
                                isConfirmed
                                  ? 'bg-green-50/70 dark:bg-green-900/15 border-green-200 dark:border-green-800'
                                  : isDeclined
                                    ? 'bg-rose-50/60 dark:bg-rose-900/15 border-rose-200 dark:border-rose-800'
                                    : 'bg-white dark:bg-gray-800 border-sky-200 dark:border-sky-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                    isConfirmed
                                      ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300'
                                      : isDeclined
                                        ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                                        : iAmSeeker
                                          ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                                          : 'bg-sky-100 dark:bg-sky-900/40 text-[#0284C7] dark:text-sky-300'
                                  }`}
                                >
                                  {isConfirmed ? (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" /> Confirmed
                                    </>
                                  ) : isDeclined ? (
                                    <>
                                      <XCircle className="w-3 h-3" /> Declined
                                    </>
                                  ) : iAmSeeker ? (
                                    <>
                                      <Clock className="w-3 h-3" /> Awaiting Confirmation
                                    </>
                                  ) : (
                                    <>
                                      <CalendarCheck className="w-3 h-3" /> Confirm Booking
                                    </>
                                  )}
                                </span>
                                <span className="text-[10px] text-gray-400">{m.time}</span>
                              </div>

                              <p className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
                                {bookingEvt.jobTitle}
                              </p>
                              <div className="mt-2 flex items-baseline justify-between bg-sky-50/70 dark:bg-gray-900/60 rounded-2xl px-3.5 py-2.5">
                                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                                  Agreed Amount
                                </span>
                                <span className="text-base font-black text-gray-900 dark:text-white">
                                  {formatMoney(bookingEvt.currency, bookingEvt.amount)}
                                </span>
                              </div>

                              <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 px-1">
                                <span>70% Deposit:</span>
                                <span className="font-bold text-[#0284C7] dark:text-sky-400">
                                  {formatMoney(bookingEvt.currency, bookingEvt.deposit70)}
                                </span>
                              </div>

                              {!isConfirmed && !isDeclined && !iAmSeeker && (
                                <div className="mt-3 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleProviderConfirmBooking(bookingEvt)}
                                    className="flex-1 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Booking
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleProviderDeclineBooking(bookingEvt)}
                                    className="px-3 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 text-gray-600 dark:text-gray-300 text-xs font-bold transition"
                                  >
                                    Decline
                                  </button>
                                </div>
                              )}

                              {!isConfirmed && !isDeclined && iAmSeeker && (
                                <p className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-900/20 rounded-xl px-3 py-2 leading-relaxed">
                                  Waiting for <strong>{bookingEvt.providerName}</strong> to confirm. You'll get an alert to pay the 70% deposit right after.
                                </p>
                              )}

                              {isDeclined && iAmSeeker && (
                                <button
                                  type="button"
                                  onClick={() => setShowQuickBookModal(true)}
                                  className="mt-3 w-full py-2 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold transition"
                                >
                                  Propose New Amount
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      }

                      if (bookingEvt?.kind === 'booking_confirmed') {
                        const iAmSeeker =
                          bookingEvt.seekerId === myId ||
                          (!isProvider && bookingEvt.providerId !== myId);
                        return (
                          <div key={m.id} className="flex justify-center my-2.5">
                            <div className="w-full max-w-sm rounded-3xl border border-green-200 dark:border-green-800 bg-gradient-to-br from-green-50 to-sky-50 dark:from-green-900/20 dark:to-sky-900/20 p-4 shadow-xs">
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-green-700 dark:text-green-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Booking Confirmed
                                </span>
                                <span className="text-[10px] text-gray-400">{m.time}</span>
                              </div>
                              <p className="text-xs font-bold text-gray-900 dark:text-white">
                                {bookingEvt.providerName} confirmed {bookingEvt.jobTitle} (
                                {formatMoney(bookingEvt.currency, bookingEvt.amount)})
                              </p>

                              {iAmSeeker && !bookingState.hasDepositPaid ? (
                                <button
                                  type="button"
                                  onClick={() => handlePayConfirmedDeposit(bookingEvt)}
                                  className="mt-3 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] hover:from-[#0EA5E9] hover:to-[#0369A1] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-sky-200/70 dark:shadow-none transition active:scale-95"
                                >
                                  <Banknote className="w-4 h-4" />
                                  Pay 70% Deposit ({formatMoney(bookingEvt.currency, bookingEvt.deposit70)})
                                </button>
                              ) : !bookingState.hasDepositPaid ? (
                                <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">
                                  Waiting for <strong>{bookingEvt.seekerName}</strong> to pay the 70% deposit ({formatMoney(bookingEvt.currency, bookingEvt.deposit70)}). You'll be notified once paid.
                                </p>
                              ) : (
                                <p className="mt-2 text-[11px] font-bold text-green-700 dark:text-green-400">
                                  ✓ 70% deposit paid into Escrow
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      }

                      if (bookingEvt?.kind === 'booking_declined') {
                        return (
                          <div key={m.id} className="flex justify-center my-2">
                            <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-center border bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800">
                              <p className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
                                Booking request for {formatMoney(bookingEvt.currency, bookingEvt.amount)} was declined. Agree on a new amount and tap <strong>Book</strong> again.
                              </p>
                              <span className="text-[9px] text-gray-400 mt-0.5 block">{m.time}</span>
                            </div>
                          </div>
                        );
                      }

                      if (bookingEvt?.kind === 'deposit_paid_alert') {
                        const iAmProvider =
                          bookingEvt.providerId === myId ||
                          (isProvider && bookingEvt.seekerId !== myId);
                        return (
                          <div key={m.id} className="flex justify-center my-2.5">
                            <div className="w-full max-w-sm rounded-3xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/25 p-4 shadow-xs">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-green-700 dark:text-green-300">
                                  <BellRing className="w-3.5 h-3.5" /> 70% Deposit Secured
                                </span>
                                <span className="text-[10px] text-gray-400">{m.time}</span>
                              </div>
                              <p className="text-xs font-bold text-gray-900 dark:text-white leading-snug">
                                {bookingEvt.seekerName} paid {formatMoney(bookingEvt.currency, bookingEvt.deposit70)} into Escrow for {bookingEvt.jobTitle}.
                              </p>
                              <p className="text-[11px] text-green-700 dark:text-green-300 mt-1">
                                {iAmProvider
                                  ? 'Notification received! You can begin work now.'
                                  : `${bookingEvt.providerName} has been notified to start work.`}
                              </p>
                              {iAmProvider && activeConv.escrow?.status === 'deposit_paid' && (
                                <button
                                  type="button"
                                  onClick={() => handleProviderStartWork(activeConv.escrow!)}
                                  className="mt-3 w-full py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-black transition"
                                >
                                  Acknowledge & Start Work
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      }

                      const isPayment = m.type === 'payment';
                      const isCall = m.type === 'call';
                      return (
                        <div key={m.id} className="flex justify-center my-2">
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-center border ${isPayment
                              ? 'bg-green-50 dark:bg-green-900/20 border-green-100 dark:border-green-800'
                              : isCall
                                ? 'bg-sky-50 dark:bg-sky-900/20 border-sky-100 dark:border-sky-800'
                                : 'bg-sky-50 dark:bg-gray-800 border-sky-100 dark:border-gray-700'
                              }`}
                          >
                            <p className="text-[11px] text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                              {m.text}
                            </p>
                            <span className="text-[9px] text-gray-400 dark:text-gray-500 mt-0.5 block">{m.time}</span>
                          </div>
                        </div>
                      );
                    }

                    const isMe = m.sender === 'me';
                    return (
                      <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[80%] sm:max-w-md p-3.5 rounded-3xl text-xs leading-relaxed ${isMe
                            ? 'bg-[#38BDF8] text-white rounded-br-none shadow-sm'
                            : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 rounded-bl-none border border-sky-100 dark:border-gray-700 shadow-xs'
                            }`}
                        >
                          {m.mediaUrl && (
                            <img
                              src={m.mediaUrl}
                              alt="Attachment"
                              className="rounded-2xl max-h-60 w-auto object-cover mb-1.5"
                            />
                          )}
                          {(!m.mediaUrl || (m.text && m.text !== '📷 Photo')) && <p>{m.text}</p>}
                          <div className="flex items-center justify-end gap-1 mt-1 select-none">
                            <span
                              className={`text-[10px] ${isMe ? 'text-sky-100' : 'text-gray-400 dark:text-gray-500'
                                }`}
                            >
                              {m.time}
                            </span>
                            {isMe && (
                              <span
                                className="inline-flex items-center ml-0.5"
                                title={
                                  m.status === 'read'
                                    ? 'Read'
                                    : m.status === 'delivered'
                                      ? 'Delivered'
                                      : 'Sent'
                                }
                              >
                                {m.status === 'read' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-cyan-200 stroke-[2.5]" />
                                ) : m.status === 'delivered' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-sky-200" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {/* Helpful booking prompt strip above input when ready to book or pay 70% */}
                {!isProvider && !activeConv.escrow && !bookingState.hasDepositPaid && (() => {
                  const latestProp = bookingState.latestProposal;
                  const hasPendingProp =
                    latestProp &&
                    !bookingState.confirmedIds.has(latestProp.proposalId) &&
                    !bookingState.declinedIds.has(latestProp.proposalId);

                  if (bookingState.latestConfirmed) {
                    return (
                      <div className="px-4 py-2 bg-green-50 dark:bg-green-900/20 border-t border-green-100 dark:border-green-800 flex items-center justify-between gap-2 shrink-0">
                        <span className="text-[11px] font-bold text-green-800 dark:text-green-300 truncate">
                          Booking confirmed! Pay 70% deposit to start
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePayConfirmedDeposit(bookingState.latestConfirmed!)}
                          className="shrink-0 px-3 py-1 rounded-xl bg-green-500 hover:bg-green-600 text-white text-[11px] font-black transition"
                        >
                          Pay {formatMoney(bookingState.latestConfirmed.currency, bookingState.latestConfirmed.deposit70)}
                        </button>
                      </div>
                    );
                  }
                  if (!hasPendingProp && activeConv.messages.length > 0) {
                    return (
                      <div className="px-4 py-2 bg-sky-50/80 dark:bg-sky-900/20 border-t border-sky-100 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
                        <span className="text-[11px] text-gray-600 dark:text-gray-300 truncate">
                          Agreed on a price? Tap <strong>Book</strong> to confirm & pay 70% safely.
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowQuickBookModal(true)}
                          className="shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-[11px] font-black transition"
                        >
                          <CalendarCheck className="w-3 h-3" /> Book
                        </button>
                      </div>
                    );
                  }
                  return null;
                })()}

                <form
                  onSubmit={handleSend}
                  className="p-3 bg-white dark:bg-gray-900 border-t border-sky-100 dark:border-gray-800 flex items-center gap-2 shrink-0"
                >
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoAttach}
                  />
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    disabled={uploadingMedia}
                    className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-gray-800 text-[#0284C7] dark:text-sky-400 flex items-center justify-center hover:bg-sky-100 dark:hover:bg-gray-700 transition shrink-0 disabled:opacity-50"
                    title="Send photo"
                  >
                    {uploadingMedia ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="text"
                    value={inputMsg}
                    onChange={(e) => setInputMsg(e.target.value)}
                    placeholder="Type a message..."
                    className="input-field py-3 text-xs flex-1 dark:bg-gray-800 dark:border-gray-700 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={!inputMsg.trim()}
                    className="w-11 h-11 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white flex items-center justify-center shadow-md shadow-sky-200 transition disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8">
                <div className="w-16 h-16 rounded-3xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mb-4">
                  <MessageSquare className="w-8 h-8 text-[#38BDF8]" />
                </div>
                <h3 className="font-extrabold text-base text-gray-800 dark:text-gray-200 mb-1">
                  Select a Conversation
                </h3>
                <p className="text-xs text-gray-400 dark:text-gray-500 max-w-sm">
                  Choose a chat from the inbox list on the left to review messages, manage escrow milestones, or view
                  payment history.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {activeConv && (
        <QuickBookModal
          isOpen={showQuickBookModal}
          onClose={() => setShowQuickBookModal(false)}
          providerName={activeConv.recipientName}
          defaultTitle={activeConv.jobTitle}
          currency={profile?.currency || 'GHS'}
          onSubmitProposal={handleSendBookingProposal}
        />
      )}

      <DepositAlertModal
        proposal={depositAlertProposal}
        onClose={() => setDepositAlertProposal(null)}
        onPayDeposit={handlePayConfirmedDeposit}
      />

      {activeConv && (
        <InitiateEscrowModal
          isOpen={showEscrowModal}
          onClose={() => setShowEscrowModal(false)}
          providerName={activeConv.recipientName}
          providerId={activeConv.recipientId}
          defaultTitle={activeConv.jobTitle}
          currency={profile?.currency || 'GHS'}
          onEscrowCreated={handleEscrowCreated}
        />
      )}

      {autoPayEscrowTx && (
        <EscrowFlowModal
          isOpen={!!autoPayEscrowTx}
          onClose={() => setAutoPayEscrowTx(null)}
          transaction={autoPayEscrowTx}
          mode={isProvider ? 'provider' : 'seeker'}
          seekerEmail={profile?.email}
          autoPay70
          onStatusChange={(updated) => {
            setAutoPayEscrowTx(updated);
            handleEscrowStatusChange(updated);
          }}
          onPaymentRecorded={handlePaymentRecorded}
        />
      )}
    </PageTransition>
  );
}
