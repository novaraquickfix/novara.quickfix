-- ==============================================================================
-- QuickFix Social Loop Schema: Provider Follows & Verified Job Reviews
-- Run this in Supabase SQL Editor
-- ==============================================================================

-- 1. Provider Follows ("My Trusted Fixers")
CREATE TABLE IF NOT EXISTS public.provider_follows (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (follower_id, provider_id)
);

CREATE INDEX IF NOT EXISTS idx_follows_follower ON public.provider_follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_provider ON public.provider_follows(provider_id);

ALTER TABLE public.provider_follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Follows readable by all"
  ON public.provider_follows FOR SELECT USING (true);

CREATE POLICY "Users manage own follows"
  ON public.provider_follows FOR ALL
  USING (auth.uid() = follower_id)
  WITH CHECK (auth.uid() = follower_id);


-- 2. Verified Post-Escrow Reviews
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  escrow_id UUID REFERENCES public.escrow_transactions(id) ON DELETE SET NULL,
  seeker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_provider ON public.reviews(provider_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_escrow
  ON public.reviews(escrow_id) WHERE escrow_id IS NOT NULL;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Reviews readable by all"
  ON public.reviews FOR SELECT USING (true);

CREATE POLICY "Seekers can submit reviews"
  ON public.reviews FOR INSERT
  WITH CHECK (auth.uid() = seeker_id);

-- Auto-update provider_profiles rating & reviews_count when a review is added
CREATE OR REPLACE FUNCTION public.sync_provider_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.provider_profiles
  SET
    rating = COALESCE((
      SELECT ROUND(AVG(rating)::numeric, 2)
      FROM public.reviews
      WHERE provider_id = NEW.provider_id
    ), 5.0),
    reviews_count = (
      SELECT COUNT(*)
      FROM public.reviews
      WHERE provider_id = NEW.provider_id
    )
  WHERE user_id = NEW.provider_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_provider_rating ON public.reviews;
CREATE TRIGGER trg_sync_provider_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.sync_provider_rating();
