-- ============================================================
-- QuickFix Admin Portal RLS Policies
-- Allows users with profiles.role = 'admin' to inspect & manage
-- providers, verifications, escrows, payments, and jobs.
-- Run this in your Supabase SQL Editor.
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- Profiles
DROP POLICY IF EXISTS "Admins can view and update all profiles" ON public.profiles;
CREATE POLICY "Admins can view and update all profiles"
  ON public.profiles FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Provider Profiles (verify, reject, inspect)
DROP POLICY IF EXISTS "Admins can manage all provider profiles" ON public.provider_profiles;
CREATE POLICY "Admins can manage all provider profiles"
  ON public.provider_profiles FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Escrow Transactions (works in progress, completed, disputes)
DROP POLICY IF EXISTS "Admins can view and manage all escrows" ON public.escrow_transactions;
CREATE POLICY "Admins can view and manage all escrows"
  ON public.escrow_transactions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Payment Records (amounts made, Paystack refs)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payment_records') THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admins can view all payment records" ON public.payment_records';
    EXECUTE 'CREATE POLICY "Admins can view all payment records" ON public.payment_records FOR SELECT USING (public.is_admin())';
  END IF;
END $$;

-- Job Requests
DROP POLICY IF EXISTS "Admins can manage all job requests" ON public.job_requests;
CREATE POLICY "Admins can manage all job requests"
  ON public.job_requests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Showcase Posts
DROP POLICY IF EXISTS "Admins can manage all showcase posts" ON public.showcase_posts;
CREATE POLICY "Admins can manage all showcase posts"
  ON public.showcase_posts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Example: Grant admin role to a user by email
-- UPDATE public.profiles SET role = 'admin', onboarding_complete = TRUE WHERE email = 'admin@quickfix.app';
