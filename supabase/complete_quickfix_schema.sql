-- ============================================================
-- QuickFix Complete Database Master Schema
-- Run this in your Supabase SQL Editor to initialize all tables
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── 1. Profiles ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email               TEXT,
  full_name           TEXT,
  avatar_url          TEXT,
  phone               TEXT,
  role                TEXT DEFAULT 'seeker' CHECK (role IN ('seeker', 'provider', 'admin')),
  country             TEXT DEFAULT 'Nigeria',
  city                TEXT,
  currency            TEXT DEFAULT 'NGN',
  language            TEXT DEFAULT 'en',
  onboarding_complete BOOLEAN DEFAULT FALSE,
  is_active           BOOLEAN DEFAULT TRUE,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ── 2. Provider Profiles ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.provider_profiles (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name           TEXT NOT NULL,
  bio                     TEXT,
  experience_years        INT DEFAULT 0,
  service_area            TEXT,
  pricing_model           TEXT DEFAULT 'fixed' CHECK (pricing_model IN ('hourly', 'fixed', 'negotiable')),
  base_price              DECIMAL(12,2),
  currency                TEXT DEFAULT 'NGN',
  rating                  DECIMAL(3,2) DEFAULT 5.0,
  reviews_count           INT DEFAULT 0,
  jobs_completed          INT DEFAULT 0,
  verification_status     TEXT DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  id_verified             BOOLEAN DEFAULT FALSE,
  trade_license_verified  BOOLEAN DEFAULT FALSE,
  is_online               BOOLEAN DEFAULT TRUE,
  availability            JSONB DEFAULT '{}',
  created_at              TIMESTAMPTZ DEFAULT NOW(),
  updated_at              TIMESTAMPTZ DEFAULT NOW()
);

-- ── 3. Service Categories ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.service_categories (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  icon        TEXT,
  description TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── 4. Seeker Interests ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.seeker_interests (
  user_id     UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES public.service_categories(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, category_id)
);

-- ── 5. Provider Categories ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.provider_categories (
  provider_id UUID REFERENCES public.provider_profiles(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES public.service_categories(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (provider_id, category_id)
);

-- ── 6. Job Requests ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.job_requests (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seeker_id           UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id         TEXT REFERENCES public.service_categories(id) ON DELETE SET NULL,
  title               TEXT NOT NULL,
  description         TEXT,
  budget              DECIMAL(12,2),
  currency            TEXT DEFAULT 'NGN',
  urgency             TEXT DEFAULT 'this-week' CHECK (urgency IN ('immediate', 'this-week', 'flexible')),
  status              TEXT DEFAULT 'open' CHECK (status IN ('open', 'quoted', 'in_progress', 'completed', 'cancelled', 'disputed')),
  location_country    TEXT,
  location_city       TEXT,
  location_area       TEXT,
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  media_urls          TEXT[] DEFAULT '{}',
  quotes_count        INT DEFAULT 0,
  accepted_quote_id   UUID,
  expires_at          TIMESTAMPTZ,
  completed_at        TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ── 7. Quotes ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.quotes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_request_id      UUID NOT NULL REFERENCES public.job_requests(id) ON DELETE CASCADE,
  provider_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount              DECIMAL(12,2) NOT NULL,
  currency            TEXT DEFAULT 'NGN',
  estimated_duration  TEXT,
  proposal            TEXT,
  status              TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'withdrawn')),
  seen_by_seeker      BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ── 8. Escrow Transactions ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.escrow_transactions (
  id                       UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_request_id           UUID REFERENCES public.job_requests(id) ON DELETE SET NULL,
  seeker_id                UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id              UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,

  -- Amounts
  total_amount             DECIMAL(12,2) NOT NULL CHECK (total_amount > 0),
  currency                 TEXT NOT NULL DEFAULT 'NGN',
  deposit_70_amount        DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.70, 2)) STORED,
  balance_30_amount        DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.30, 2)) STORED,
  platform_fee_amount      DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.02, 2)) STORED,
  provider_payout_amount   DECIMAL(12,2) GENERATED ALWAYS AS (ROUND(total_amount * 0.98, 2)) STORED,

  -- Status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN (
      'pending',
      'deposit_paid',
      'work_in_progress',
      'completion_uploaded',
      'seeker_approved',
      'balance_paid',
      'released',
      'disputed',
      'refunded'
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

  created_at               TIMESTAMPTZ DEFAULT NOW(),
  updated_at               TIMESTAMPTZ DEFAULT NOW()
);

-- ── 9. Messages ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id TEXT NOT NULL,
  sender_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message_type    TEXT DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'file', 'system')),
  content         TEXT,
  media_url       TEXT,
  is_read         BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ── 10. Showcase Posts ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.showcase_posts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caption         TEXT,
  media_urls      TEXT[] NOT NULL DEFAULT '{}',
  media_type      TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image','video','mixed')),
  category_id     TEXT REFERENCES public.service_categories(id) ON DELETE SET NULL,
  location_city   TEXT,
  location_country TEXT,
  likes_count     INT NOT NULL DEFAULT 0,
  comments_count  INT NOT NULL DEFAULT 0,
  is_published    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_profiles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_requests        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escrow_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.showcase_posts      ENABLE ROW LEVEL SECURITY;

-- Basic RLS Policies
CREATE POLICY "Public profiles are readable" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Public provider profiles readable" ON public.provider_profiles FOR SELECT USING (true);
CREATE POLICY "Providers can update own profile"  ON public.provider_profiles FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Job requests are viewable by all" ON public.job_requests FOR SELECT USING (true);
CREATE POLICY "Seekers can create job requests"  ON public.job_requests FOR INSERT WITH CHECK (auth.uid() = seeker_id);
CREATE POLICY "Seekers can update own requests"  ON public.job_requests FOR UPDATE USING (auth.uid() = seeker_id);

CREATE POLICY "Escrow visible to participants"  ON public.escrow_transactions FOR SELECT USING (auth.uid() = seeker_id OR auth.uid() = provider_id);
CREATE POLICY "Seeker creates escrow"           ON public.escrow_transactions FOR INSERT WITH CHECK (auth.uid() = seeker_id);
CREATE POLICY "Participants update escrow"      ON public.escrow_transactions FOR UPDATE USING (auth.uid() = seeker_id OR auth.uid() = provider_id);

CREATE POLICY "Messages readable by sender/auth" ON public.messages FOR SELECT USING (auth.uid() = sender_id OR true);
CREATE POLICY "Users can send messages"          ON public.messages FOR INSERT WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Showcase posts readable by all"  ON public.showcase_posts FOR SELECT USING (is_published = true);
CREATE POLICY "Providers manage showcase posts" ON public.showcase_posts FOR ALL USING (auth.uid() = provider_id);
