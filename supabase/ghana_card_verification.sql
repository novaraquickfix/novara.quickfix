-- ============================================================
-- Ghana Card & Phone Number Verification Columns
-- Run this in your Supabase SQL Editor
-- ============================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT FALSE;

ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS ghana_card_number TEXT,
  ADD COLUMN IF NOT EXISTS ghana_card_image_url TEXT,
  ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_provider_ghana_card_unique
  ON public.provider_profiles (ghana_card_number)
  WHERE ghana_card_number IS NOT NULL;
