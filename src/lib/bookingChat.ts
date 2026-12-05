export const BOOKING_MSG_PREFIX = '__QF_BOOKING__';

export interface BookingProposalPayload {
  kind: 'booking_proposal';
  proposalId: string;
  jobTitle: string;
  amount: number;
  currency: string;
  deposit70: number;
  balance30: number;
  payout: number;
  seekerId: string;
  providerId: string;
  seekerName: string;
  providerName: string;
}

export interface BookingConfirmedPayload {
  kind: 'booking_confirmed';
  proposalId: string;
  jobTitle: string;
  amount: number;
  currency: string;
  deposit70: number;
  balance30: number;
  payout: number;
  seekerId: string;
  providerId: string;
  seekerName: string;
  providerName: string;
}

export interface BookingDeclinedPayload {
  kind: 'booking_declined';
  proposalId: string;
  jobTitle: string;
  amount: number;
  currency: string;
  reason?: string;
}

export interface DepositPaidAlertPayload {
  kind: 'deposit_paid_alert';
  proposalId?: string;
  escrowId?: string;
  jobTitle: string;
  amount: number;
  deposit70: number;
  currency: string;
  seekerId: string;
  providerId: string;
  seekerName: string;
  providerName: string;
}

export type BookingChatEvent =
  | BookingProposalPayload
  | BookingConfirmedPayload
  | BookingDeclinedPayload
  | DepositPaidAlertPayload;

export function encodeBookingMessage(event: BookingChatEvent): string {
  return `${BOOKING_MSG_PREFIX}${JSON.stringify(event)}`;
}

export function parseBookingMessage(content?: string | null): BookingChatEvent | null {
  if (!content || !content.startsWith(BOOKING_MSG_PREFIX)) return null;
  try {
    const parsed = JSON.parse(content.slice(BOOKING_MSG_PREFIX.length));
    if (parsed && typeof parsed.kind === 'string') {
      return parsed as BookingChatEvent;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatMoney(currency: string, amount: number): string {
  return `${currency || 'GHS'} ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getBookingMessagePreview(content?: string | null): string {
  const evt = parseBookingMessage(content);
  if (!evt) return content || '';
  switch (evt.kind) {
    case 'booking_proposal':
      return `📋 Booking request (${formatMoney(evt.currency, evt.amount)}) — awaiting confirmation`;
    case 'booking_confirmed':
      return `✅ Booking confirmed! Pay 70% deposit (${formatMoney(evt.currency, evt.deposit70)})`;
    case 'booking_declined':
      return `❌ Booking declined (${formatMoney(evt.currency, evt.amount)})`;
    case 'deposit_paid_alert':
      return `🔔 70% Deposit paid (${formatMoney(evt.currency, evt.deposit70)}) — Work can begin!`;
    default:
      return content || '';
  }
}
