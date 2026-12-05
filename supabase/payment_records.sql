-- ==============================================================================
-- QuickFix Payment Records & Saved Payment Methods Schema
-- Run this in Supabase SQL Editor
-- ==============================================================================

-- 1. Payment Records (Audit Log for Escrow 70% deposits, 30% balance, and refunds)
CREATE TABLE IF NOT EXISTS public.payment_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id TEXT,
  escrow_id UUID REFERENCES public.escrow_transactions(id) ON DELETE SET NULL,
  seeker_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  provider_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency TEXT DEFAULT 'NGN',
  paystack_reference TEXT UNIQUE NOT NULL,
  paystack_status TEXT DEFAULT 'success' CHECK (paystack_status IN ('pending', 'success', 'failed')),
  payment_type TEXT NOT NULL CHECK (payment_type IN ('70_deposit', '30_balance', 'refund')),
  method TEXT DEFAULT 'card' CHECK (method IN ('card', 'bank_transfer', 'ussd', 'mobile_money')),
  job_title TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for lightning fast lookups
CREATE INDEX IF NOT EXISTS idx_payment_records_conversation ON public.payment_records(conversation_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_escrow ON public.payment_records(escrow_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_seeker ON public.payment_records(seeker_id);

-- Enable RLS
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own payment records"
  ON public.payment_records FOR SELECT
  USING (auth.uid() = seeker_id OR auth.uid() = provider_id);

CREATE POLICY "Users can insert payment records"
  ON public.payment_records FOR INSERT
  WITH CHECK (auth.uid() = seeker_id);


-- 2. Saved Payment Methods (Tokenized Cards for 1-Tap Checkout via Paystack)
CREATE TABLE IF NOT EXISTS public.saved_payment_methods (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  paystack_auth_code TEXT,
  card_last4 TEXT NOT NULL,
  card_brand TEXT DEFAULT 'card',
  exp_month INT,
  exp_year INT,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_pm_user ON public.saved_payment_methods(user_id);

ALTER TABLE public.saved_payment_methods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own payment methods"
  ON public.saved_payment_methods FOR ALL
  USING (auth.uid() = user_id);
