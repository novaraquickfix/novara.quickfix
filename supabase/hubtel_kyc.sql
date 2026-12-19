-- ==============================================================================
-- QuickFix Hubtel Ghana Card & Mobile Money Cross-Verification Columns
-- Stores Hubtel MoMo registered name check + NIA Ghana Card match results.
-- Run this in your Supabase SQL Editor.
-- ==============================================================================

ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS momo_network          TEXT
    CHECK (momo_network IN ('mtn-gh', 'vodafone-gh', 'tigo-gh')),
  ADD COLUMN IF NOT EXISTS momo_registered_name  TEXT,
  ADD COLUMN IF NOT EXISTS kyc_surname           TEXT,
  ADD COLUMN IF NOT EXISTS kyc_firstnames        TEXT,
  ADD COLUMN IF NOT EXISTS kyc_gender            TEXT
    CHECK (kyc_gender IN ('male', 'female')),
  ADD COLUMN IF NOT EXISTS kyc_date_of_birth     TEXT,
  ADD COLUMN IF NOT EXISTS kyc_match_score       TEXT,
  ADD COLUMN IF NOT EXISTS kyc_provider          TEXT DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS kyc_name_matches_momo BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS kyc_checked_at        TIMESTAMPTZ;

NOTIFY pgrst, 'reload schema';
