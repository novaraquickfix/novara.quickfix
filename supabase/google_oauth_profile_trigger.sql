-- ==============================================================================
-- QuickFix Google OAuth & Signup Auto-Profile Trigger + Insert RLS Policy
-- Ensures brand-new Google OAuth users get a public.profiles row automatically
-- and allows authenticated users to insert/upsert their own non-admin profile.
-- Run this in Supabase SQL Editor.
-- ==============================================================================

-- 1. Allow authenticated users to insert their own profile (never as 'admin')
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND role IN ('seeker', 'provider')
  );

-- 2. Trigger function: auto-create profile row whenever a user registers
--    (works for both Email/Password and Google OAuth signups)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  meta_role TEXT := COALESCE(NEW.raw_user_meta_data->>'role', 'seeker');
  meta_name TEXT := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(COALESCE(NEW.email, ''), '@', 1),
    'QuickFix User'
  );
  meta_avatar TEXT := NEW.raw_user_meta_data->>'avatar_url';
BEGIN
  IF meta_role NOT IN ('seeker', 'provider') THEN
    meta_role := 'seeker';
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    avatar_url,
    role,
    country,
    currency,
    language,
    onboarding_complete
  )
  VALUES (
    NEW.id,
    NEW.email,
    meta_name,
    meta_avatar,
    meta_role,
    'Ghana',
    'GHS',
    'en',
    FALSE
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
