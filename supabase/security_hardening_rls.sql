-- ==============================================================================
-- QuickFix Security Hardening: RLS & Private Storage Policies
-- Fixes:
--   1. Prevent privilege escalation (users changing their own profiles.role / is_active)
--   2. Restrict public.messages SELECT/INSERT/UPDATE strictly to conversation participants
--   3. Add missing RLS policies on public.quotes so quote workflow works securely
--   4. Create private 'id-verifications' bucket for Ghana Card ID documents (owner + admin only)
--
-- Run this in your Supabase SQL Editor AFTER complete_quickfix_schema.sql,
-- ghana_card_verification.sql, and admin_portal_rls.sql.
-- ==============================================================================

-- ── 0. Ensure helper is_admin() has a locked search_path ────────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- ── 1. Prevent profiles.role & profiles.is_active self-escalation ───────────
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  caller_id UUID := auth.uid();
BEGIN
  -- Allow trusted backend service_role or direct SQL Editor admin sessions
  IF jwt_role = 'service_role' OR caller_id IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Unauthorized: role cannot be changed by the user';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Unauthorized: account active status can only be changed by an administrator';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- ── 2. Lock down public.messages to conversation participants only ─────────
-- Conversation IDs follow the deterministic pattern '<uuid_a>__<uuid_b>'
DROP POLICY IF EXISTS "Messages readable by sender/auth" ON public.messages;
DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
DROP POLICY IF EXISTS "Conversation participants can read messages" ON public.messages;
DROP POLICY IF EXISTS "Conversation participants can send messages" ON public.messages;
DROP POLICY IF EXISTS "Recipients can mark conversation messages read" ON public.messages;

CREATE POLICY "Conversation participants can read messages"
  ON public.messages FOR SELECT
  USING (
    auth.uid() = sender_id
    OR auth.uid()::text = ANY(string_to_array(conversation_id, '__'))
    OR public.is_admin()
  );

CREATE POLICY "Conversation participants can send messages"
  ON public.messages FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id
    AND (
      auth.uid()::text = ANY(string_to_array(conversation_id, '__'))
      OR public.is_admin()
    )
  );

CREATE POLICY "Recipients can mark conversation messages read"
  ON public.messages FOR UPDATE
  USING (
    auth.uid()::text = ANY(string_to_array(conversation_id, '__'))
    AND auth.uid() <> sender_id
  )
  WITH CHECK (
    auth.uid()::text = ANY(string_to_array(conversation_id, '__'))
    AND auth.uid() <> sender_id
  );

CREATE OR REPLACE FUNCTION public.enforce_message_read_only_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  caller_id UUID := auth.uid();
BEGIN
  IF jwt_role = 'service_role' OR caller_id IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
     OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.message_type IS DISTINCT FROM OLD.message_type
     OR NEW.content IS DISTINCT FROM OLD.content
     OR NEW.media_url IS DISTINCT FROM OLD.media_url
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Message contents are immutable; only read state can be updated';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_message_read_only_update ON public.messages;
CREATE TRIGGER trg_enforce_message_read_only_update
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_message_read_only_update();

-- ── 3. Add missing RLS policies for public.quotes ──────────────────────────
DROP POLICY IF EXISTS "Quote participants and admins can view quotes" ON public.quotes;
DROP POLICY IF EXISTS "Providers can submit quotes" ON public.quotes;
DROP POLICY IF EXISTS "Providers can update own pending quotes" ON public.quotes;
DROP POLICY IF EXISTS "Seekers can respond to quotes on their requests" ON public.quotes;
DROP POLICY IF EXISTS "Providers can delete own pending quotes" ON public.quotes;
DROP POLICY IF EXISTS "Admins can manage all quotes" ON public.quotes;

CREATE POLICY "Quote participants and admins can view quotes"
  ON public.quotes FOR SELECT
  USING (
    auth.uid() = provider_id
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.job_requests jr
      WHERE jr.id = job_request_id
        AND jr.seeker_id = auth.uid()
    )
  );

CREATE POLICY "Providers can submit quotes"
  ON public.quotes FOR INSERT
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (
      SELECT 1 FROM public.job_requests jr
      WHERE jr.id = job_request_id
        AND jr.seeker_id <> auth.uid()
    )
  );

CREATE POLICY "Providers can update own pending quotes"
  ON public.quotes FOR UPDATE
  USING (
    auth.uid() = provider_id
    AND status = 'pending'
  )
  WITH CHECK (
    auth.uid() = provider_id
    AND status IN ('pending', 'withdrawn')
  );

CREATE POLICY "Seekers can respond to quotes on their requests"
  ON public.quotes FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.job_requests jr
      WHERE jr.id = job_request_id
        AND jr.seeker_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.job_requests jr
      WHERE jr.id = job_request_id
        AND jr.seeker_id = auth.uid()
    )
    AND status IN ('pending', 'accepted', 'rejected')
  );

CREATE POLICY "Providers can delete own pending quotes"
  ON public.quotes FOR DELETE
  USING (
    auth.uid() = provider_id
    AND status = 'pending'
  );

CREATE POLICY "Admins can manage all quotes"
  ON public.quotes FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ── 4. Private Storage Bucket for Ghana Card / Identity Verification ───────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'id-verifications',
  'id-verifications',
  FALSE,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Owner or admin can view id verification files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload own id verification" ON storage.objects;
DROP POLICY IF EXISTS "Owner or admin can update id verification files" ON storage.objects;
DROP POLICY IF EXISTS "Owner or admin can delete id verification files" ON storage.objects;

CREATE POLICY "Owner or admin can view id verification files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'id-verifications'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

CREATE POLICY "Authenticated users can upload own id verification"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'id-verifications'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owner or admin can update id verification files"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'id-verifications'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'id-verifications'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

CREATE POLICY "Owner or admin can delete id verification files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'id-verifications'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ── 5. Lock provider verification fields from client self-approval ─────────
-- Only admins (or service_role) can set verification_status = 'verified' or id_verified = TRUE.
-- Any Ghana Card number/image change by a provider resets verification to 'pending' for admin review.
CREATE OR REPLACE FUNCTION public.protect_provider_verification_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  caller_id UUID := auth.uid();
BEGIN
  IF jwt_role = 'service_role' OR caller_id IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.id_verified := FALSE;
    NEW.verified_at := NULL;
    IF NEW.verification_status = 'verified' THEN
      NEW.verification_status := 'pending';
    END IF;
    RETURN NEW;
  END IF;

  -- On UPDATE by provider: changing Ghana Card ID or photo requires fresh Admin review
  IF NEW.ghana_card_number IS DISTINCT FROM OLD.ghana_card_number
     OR NEW.ghana_card_image_url IS DISTINCT FROM OLD.ghana_card_image_url
  THEN
    NEW.id_verified := FALSE;
    NEW.verified_at := NULL;
    IF COALESCE(NULLIF(trim(NEW.ghana_card_number), ''), '') <> '' THEN
      NEW.verification_status := 'pending';
    ELSE
      NEW.verification_status := 'unverified';
    END IF;
    RETURN NEW;
  END IF;

  -- Otherwise preserve existing admin-controlled verification state (never self-verify)
  NEW.id_verified := OLD.id_verified;
  NEW.verified_at := OLD.verified_at;
  IF NEW.verification_status = 'verified' AND OLD.verification_status <> 'verified' THEN
    NEW.verification_status := CASE
      WHEN COALESCE(NULLIF(trim(NEW.ghana_card_number), ''), '') <> '' THEN 'pending'
      ELSE OLD.verification_status
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_provider_verification ON public.provider_profiles;
CREATE TRIGGER trg_protect_provider_verification
  BEFORE INSERT OR UPDATE ON public.provider_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_provider_verification_columns();

NOTIFY pgrst, 'reload schema';
