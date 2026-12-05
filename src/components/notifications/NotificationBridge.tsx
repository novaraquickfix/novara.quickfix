import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import {
  supabase,
  isSupabaseConfigured,
  isValidUuid,
  type DbMessageRecord,
} from '../../lib/supabase';
import { getBookingMessagePreview } from '../../lib/bookingChat';
import type { EscrowTransaction } from '../../types/escrow';
import {
  getDeviceNotifEnabledPref,
  getNotificationPermission,
  getStoredNotifPrefs,
  showSystemNotification,
  syncExistingPushSubscription,
} from '../../lib/notifications';

const ESCROW_STAGE_LABEL: Record<string, { title: string; body: (t: EscrowTransaction) => string }> = {
  deposit_paid: {
    title: '70% Deposit Funded 💰',
    body: (t) => `${t.job_title || 'Escrow job'} is funded in escrow and ready to start.`,
  },
  work_in_progress: {
    title: 'Work Started 🛠️',
    body: (t) => `${t.provider_name || 'Your provider'} started work on ${t.job_title || 'your job'}.`,
  },
  completion_uploaded: {
    title: 'Completion Proof Uploaded 📸',
    body: (t) => `Photos submitted for ${t.job_title || 'your booking'}. Review & approve to release balance.`,
  },
  seeker_approved: {
    title: 'Work Approved by Client ✅',
    body: (t) => `${t.seeker_name || 'Client'} approved ${t.job_title || 'the completed job'}.`,
  },
  balance_paid: {
    title: '30% Final Balance Paid 💳',
    body: (t) => `Final 30% received for ${t.job_title || 'escrow job'}. Processing payout.`,
  },
  released: {
    title: '98% Payout Released 🎉',
    body: (t) => `Escrow completed for ${t.job_title || 'your booking'}!`,
  },
  disputed: {
    title: 'Escrow Dispute Raised ⚠️',
    body: (t) => `A dispute was opened on ${t.job_title || 'an escrow job'}. QuickFix mediation will review.`,
  },
  refunded: {
    title: 'Escrow Refunded',
    body: (t) => `Funds for ${t.job_title || 'your booking'} have been refunded.`,
  },
};

export function NotificationBridge() {
  const { profile } = useAuthStore();
  const notify = useUiStore((s) => s.notify);
  const inActiveChat = useUiStore((s) => s.inActiveChat);
  const location = useLocation();

  const routeRef = useRef(location.pathname);
  const inChatRef = useRef(inActiveChat);
  routeRef.current = location.pathname;
  inChatRef.current = inActiveChat;

  useEffect(() => {
    const uid = profile?.id;
    if (!uid || !isSupabaseConfigured() || !isValidUuid(uid)) return;

    // Register Service Worker & sync Web Push subscription if permission already granted
    syncExistingPushSubscription(uid);

    const canFireOsAlert = () =>
      getNotificationPermission() === 'granted' && getDeviceNotifEnabledPref(uid);

    const channel = supabase
      .channel(`device-notifs-${uid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const m = payload.new as DbMessageRecord;
          const participants = (m.conversation_id || '').split('__');
          if (!participants.includes(uid) || m.sender_id === uid) return;

          const prefs = getStoredNotifPrefs(uid);
          if (!prefs.messageAlerts) return;

          const preview = getBookingMessagePreview(m.content) || 'Sent you a message';
          const isBookingEvent = preview !== (m.content || '');
          const title = isBookingEvent ? 'QuickFix Booking Update' : 'New QuickFix Message';

          const isViewingActiveChat =
            typeof document !== 'undefined' &&
            !document.hidden &&
            routeRef.current === '/messages' &&
            inChatRef.current;

          if (!isViewingActiveChat) {
            if (canFireOsAlert()) {
              showSystemNotification({
                title,
                body: preview,
                url: '/messages',
                tag: `msg-${m.conversation_id}`,
              });
            }
            if (typeof document !== 'undefined' && !document.hidden) {
              notify(title, preview, isBookingEvent ? 'success' : 'info');
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escrow_transactions' },
        (payload) => {
          const esc = payload.new as EscrowTransaction | undefined;
          const prev = payload.old as Partial<EscrowTransaction> | undefined;
          if (!esc || (esc.seeker_id !== uid && esc.provider_id !== uid)) return;
          if (payload.eventType === 'UPDATE' && prev?.status === esc.status) return;

          const prefs = getStoredNotifPrefs(uid);
          if (!prefs.escrowAlerts) return;

          const info = ESCROW_STAGE_LABEL[esc.status] || {
            title: 'Escrow Booking Update',
            body: (t: EscrowTransaction) => `${t.job_title || 'Booking'} updated to ${esc.status.replace(/_/g, ' ')}.`,
          };
          const body = info.body(esc);

          if (canFireOsAlert()) {
            showSystemNotification({
              title: info.title,
              body,
              url: '/bookings',
              tag: `escrow-${esc.id}-${esc.status}`,
            });
          }
          if (typeof document !== 'undefined' && !document.hidden) {
            notify(info.title, body, esc.status === 'disputed' ? 'warning' : 'success');
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'job_requests' },
        (payload) => {
          if (profile.role !== 'provider') return;
          const req = payload.new as { id: string; seeker_id: string; title: string; location_city?: string | null };
          if (!req || req.seeker_id === uid) return;

          const prefs = getStoredNotifPrefs(uid);
          if (!prefs.jobAlerts) return;

          const title = 'New Job Request Available 🔧';
          const body = req.location_city ? `${req.title} · ${req.location_city}` : req.title;

          if (canFireOsAlert()) {
            showSystemNotification({
              title,
              body,
              url: '/home',
              tag: `job-${req.id}`,
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'provider_profiles' },
        (payload) => {
          const prov = payload.new as {
            user_id: string;
            verification_status?: 'unverified' | 'pending' | 'verified' | 'rejected';
            id_verified?: boolean;
          };
          const prev = payload.old as { verification_status?: string } | undefined;
          if (!prov || prov.user_id !== uid) return;
          if (!prov.verification_status || prov.verification_status === prev?.verification_status) return;

          const currentProfile = useAuthStore.getState().profile;
          if (currentProfile) {
            useAuthStore.getState().setProfile({
              ...currentProfile,
              verification_status: prov.verification_status,
              id_verified: !!prov.id_verified,
            });
          }

          if (prov.verification_status === 'verified' && prov.id_verified) {
            const title = 'Verified ID Approved! 🛡️';
            const body = 'Your Ghana Card has been approved by QuickFix Admin. Your Verified ID badge is now live!';
            if (canFireOsAlert()) {
              showSystemNotification({ title, body, url: '/home', tag: `kyc-${uid}-verified` });
            }
            notify(title, body, 'success');
          } else if (prov.verification_status === 'rejected') {
            const title = 'ID Verification Rejected';
            const body = 'Please upload a clearer Ghana Card front photo in Settings or your Provider Hub.';
            if (canFireOsAlert()) {
              showSystemNotification({ title, body, url: '/profile', tag: `kyc-${uid}-rejected` });
            }
            notify(title, body, 'warning');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, profile?.role, notify]);

  return null;
}
