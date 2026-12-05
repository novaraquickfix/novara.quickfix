export type EscrowStatus =
  | 'pending'
  | 'deposit_paid'
  | 'work_in_progress'
  | 'completion_uploaded'
  | 'seeker_approved'
  | 'balance_paid'
  | 'released'
  | 'disputed'
  | 'refunded';

export type PayoutTransferStatus =
  | 'pending'
  | 'queued'
  | 'success'
  | 'failed'
  | 'awaiting_bank_details';

export interface EscrowTransaction {
  id: string;
  job_request_id?: string;
  seeker_id: string;
  provider_id: string;
  total_amount: number;
  currency: string;
  deposit_70_amount: number;
  balance_30_amount: number;
  platform_fee_amount: number;
  provider_payout_amount: number;
  status: EscrowStatus;
  deposit_reference?: string | null;
  balance_reference?: string | null;
  payout_transfer_code?: string | null;
  payout_transfer_status?: PayoutTransferStatus | null;
  deposit_paid_at?: string;
  work_started_at?: string;
  completion_photo_urls?: string[];
  completion_notes?: string;
  completion_uploaded_at?: string;
  seeker_approved_at?: string;
  balance_paid_at?: string;
  payout_released_at?: string;
  disputed_at?: string;
  job_title?: string;
  provider_name?: string;
  seeker_name?: string;
  created_at: string;
  updated_at?: string;
}
