// Payment types for Paystack integration & in-app records

export type PaymentMethod = 'card' | 'bank_transfer' | 'ussd' | 'mobile_money';
export type PaymentType = '70_deposit' | '30_balance';
export type PaymentRecordStatus = 'pending' | 'success' | 'failed';

export interface PaymentRecord {
  id: string;
  conversationId: string;
  escrowId: string;
  seekerId: string;
  amount: number;
  currency: string;
  paystackReference: string;
  paystackStatus: PaymentRecordStatus;
  paymentType: PaymentType;
  method: PaymentMethod;
  jobTitle: string;
  createdAt: string;
}

export interface SavedCard {
  id: string;
  last4: string;
  brand: 'visa' | 'mastercard' | 'verve' | 'unknown';
  expMonth: number;
  expYear: number;
  paystackAuthCode?: string;
  isDefault: boolean;
  addedAt: string;
}

export interface CallRecord {
  id: string;
  conversationId: string;
  initiatedBy: 'me' | 'other';
  recipientName: string;
  status: 'initiated' | 'connected' | 'missed' | 'ended';
  durationSeconds?: number;
  timestamp: string;
}
