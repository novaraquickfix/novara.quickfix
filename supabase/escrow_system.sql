-- ============================================================
-- QuickFix Escrow System Schema (Self-Contained & Safe)
-- Flow: 70% deposit → work → completion proof → approve → 98% payout
-- Platform fee: 2%
-- ============================================================

-- 1. Ensure prerequisite tables exist if not already created
CREATE TABLE IF NOT EXISTS public.profiles (
  id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email               TEXT,
  full_name           TEXT,
  avatar_url          TEXT,
  phone               TEXT,
  role                TEXT DEFAULT 'seeker' CHECK (role IN ('seeker', 'provider', 'admin')),
  country             TEXT DEFAULT 'Ghana',
  city                TEXT,
  currency            TEXT DEFAULT 'GHS',
  language            TEXT DEFAULT 'en',
  onboarding_complete BOOLEAN DEFAULT FALSE,
  is_active           BOOLEAN DEFAULT TRUE,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.job_requests (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seeker_id           UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id         TEXT,
  title               TEXT NOT NULL,
  description         TEXT,
  budget              DECIMAL(12,2),
  currency            TEXT DEFAULT 'NGN',
  urgency             TEXT DEFAULT 'this-week',
  status              TEXT DEFAULT 'open',
  location_city       TEXT,
  location_country    TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Escrow Transactions Table
CREATE TABLE IF NOT EXISTS public.escrow_transactions (
  id                       UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_request_id           UUID REFERENCES public.job_requests(id) ON DELETE SET NULL,
  seeker_id                UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Amounts
  total_amount             DECIMAL(12,2) NOT NULL CHECK (total_amount > 0),
  currency                 TEXT NOT NULL DEFAULT 'NGN',
  deposit_70_amount        DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.70, 2)) STORED,
  balance_30_amount        DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.30, 2)) STORED,
  platform_fee_amount      DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.02, 2)) STORED,
  provider_payout_amount   DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.98, 2)) STORED,

  -- Status flow:
  -- pending -> deposit_paid -> work_in_progress -> completion_uploaded -> seeker_approved -> released
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN (
      'pending',              -- Escrow created, waiting 70% deposit
      'deposit_paid',         -- 70% deposited by seeker into escrow
      'work_in_progress',     -- Provider notified and started work
      'completion_uploaded',  -- Provider completed work and uploaded photos
      'seeker_approved',      -- Seeker reviewed photos & approved completion
      'balance_paid',         -- 30% balance paid by seeker
      'released',             -- 98% funds disbursed to provider (2% platform fee retained)
      'disputed',             -- Raised dispute by either party
      'refunded'              -- Refunded to seeker
    )
  ),

  -- Timestamps per stage
  deposit_paid_at          TIMESTAMPTZ,
  work_started_at          TIMESTAMPTZ,
  completion_uploaded_at   TIMESTAMPTZ,
  seeker_approved_at       TIMESTAMPTZ,
  balance_paid_at          TIMESTAMPTZ,
  payout_released_at       TIMESTAMPTZ,
  disputed_at              TIMESTAMPTZ,

  -- Completion proof
  completion_photo_urls    TEXT[] DEFAULT '{}',
  completion_notes         TEXT,

  -- Denormalized display info
  job_title                TEXT,
  provider_name            TEXT,
  seeker_name              TEXT,

  -- Timestamps
  created_at               TIMESTAMPTZ DEFAULT NOW(),
  updated_at               TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION public.update_escrow_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS escrow_update_timestamp ON public.escrow_transactions;
CREATE TRIGGER escrow_update_timestamp
  BEFORE UPDATE ON public.escrow_transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_escrow_timestamp();

-- 4. Indexes for optimal lookup
CREATE INDEX IF NOT EXISTS idx_escrow_seeker   ON public.escrow_transactions(seeker_id);
CREATE INDEX IF NOT EXISTS idx_escrow_provider  ON public.escrow_transactions(provider_id);
CREATE INDEX IF NOT EXISTS idx_escrow_job       ON public.escrow_transactions(job_request_id);
CREATE INDEX IF NOT EXISTS idx_escrow_status    ON public.escrow_transactions(status);

-- 5. Row Level Security (RLS)
ALTER TABLE public.escrow_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parties can view their escrow" ON public.escrow_transactions;
CREATE POLICY "Parties can view their escrow"
  ON public.escrow_transactions FOR SELECT
  USING (auth.uid() = seeker_id OR auth.uid() = provider_id);

DROP POLICY IF EXISTS "Seeker can create escrow" ON public.escrow_transactions;
CREATE POLICY "Seeker can create escrow"
  ON public.escrow_transactions FOR INSERT
  WITH CHECK (auth.uid() = seeker_id);

DROP POLICY IF EXISTS "Parties can update escrow" ON public.escrow_transactions;
CREATE POLICY "Parties can update escrow"
  ON public.escrow_transactions FOR UPDATE
  USING (auth.uid() = seeker_id OR auth.uid() = provider_id);

-- 6. Enable Realtime if publication exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.escrow_transactions;
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Realtime publication can already have the table or be managed via UI
  NULL;
END;
$$;
