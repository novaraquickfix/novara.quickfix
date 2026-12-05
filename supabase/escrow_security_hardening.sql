-- ==============================================================================
-- QuickFix Escrow Security Hardening & Server-Verified Paystack Settlement
-- Run this in your Supabase SQL Editor AFTER complete_quickfix_schema.sql,
-- escrow_system.sql, payment_records.sql, and admin_portal_rls.sql.
-- ==============================================================================

-- 1. Add Paystack transfer & verification tracking columns to escrow_transactions
ALTER TABLE public.escrow_transactions
  ADD COLUMN IF NOT EXISTS deposit_reference      TEXT,
  ADD COLUMN IF NOT EXISTS balance_reference      TEXT,
  ADD COLUMN IF NOT EXISTS payout_transfer_code   TEXT,
  ADD COLUMN IF NOT EXISTS payout_transfer_status TEXT DEFAULT 'pending'
    CHECK (payout_transfer_status IN ('pending', 'queued', 'success', 'failed', 'awaiting_bank_details'));

-- 2. Add Paystack payout recipient columns to provider_profiles
ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS payout_channel         TEXT DEFAULT 'mobile_money'
    CHECK (payout_channel IN ('mobile_money', 'ghipss', 'nuban')),
  ADD COLUMN IF NOT EXISTS payout_bank_name       TEXT,
  ADD COLUMN IF NOT EXISTS payout_bank_code       TEXT,
  ADD COLUMN IF NOT EXISTS payout_account_number  TEXT,
  ADD COLUMN IF NOT EXISTS payout_account_name    TEXT,
  ADD COLUMN IF NOT EXISTS paystack_recipient_code TEXT;

-- 3. Lock down payment_records INSERT so clients cannot forge 'success' rows
--    (Only service_role Edge Functions bypass RLS to insert verified payments)
DROP POLICY IF EXISTS "Users can insert payment records" ON public.payment_records;

-- 4. Lock down escrow_transactions UPDATE policies by participant role
DROP POLICY IF EXISTS "Participants update escrow" ON public.escrow_transactions;
DROP POLICY IF EXISTS "Parties can update escrow" ON public.escrow_transactions;

CREATE POLICY "Seeker can dispute active escrow"
  ON public.escrow_transactions FOR UPDATE
  USING (auth.uid() = seeker_id)
  WITH CHECK (
    auth.uid() = seeker_id
    AND status = 'disputed'
  );

CREATE POLICY "Provider can advance work stages or dispute"
  ON public.escrow_transactions FOR UPDATE
  USING (auth.uid() = provider_id)
  WITH CHECK (
    auth.uid() = provider_id
    AND status IN ('work_in_progress', 'completion_uploaded', 'disputed')
  );

-- 5. Strict BEFORE UPDATE Trigger enforcing immutable financials & allowed transitions
CREATE OR REPLACE FUNCTION public.enforce_escrow_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  caller_id UUID := auth.uid();
  is_admin_user BOOLEAN := FALSE;
BEGIN
  -- Trusted backend Edge Functions (service_role) or direct SQL admin sessions bypass client guards
  IF jwt_role = 'service_role' OR caller_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = caller_id AND role = 'admin'
  ) INTO is_admin_user;

  -- Financial terms & references are strictly immutable from client sessions
  IF NEW.seeker_id IS DISTINCT FROM OLD.seeker_id
     OR NEW.provider_id IS DISTINCT FROM OLD.provider_id
     OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.deposit_reference IS DISTINCT FROM OLD.deposit_reference
     OR NEW.balance_reference IS DISTINCT FROM OLD.balance_reference
     OR NEW.payout_transfer_code IS DISTINCT FROM OLD.payout_transfer_code
     OR NEW.payout_transfer_status IS DISTINCT FROM OLD.payout_transfer_status
  THEN
    RAISE EXCEPTION 'Financial terms and Paystack references cannot be modified from client';
  END IF;

  -- Admins may mediate disputes (released / refunded)
  IF is_admin_user THEN
    IF OLD.status = 'disputed' AND NEW.status IN ('released', 'refunded', 'disputed') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Admins may only resolve disputed escrows';
  END IF;

  -- Payment-verified stages must come strictly from service_role Edge Functions
  IF NEW.status IN ('deposit_paid', 'seeker_approved', 'balance_paid', 'released', 'refunded') THEN
    RAISE EXCEPTION 'Payment status (%) requires server-side Paystack verification', NEW.status;
  END IF;

  -- Provider work transitions
  IF caller_id = OLD.provider_id THEN
    IF OLD.status = 'deposit_paid' AND NEW.status = 'work_in_progress' THEN
      RETURN NEW;
    ELSIF OLD.status = 'work_in_progress' AND NEW.status = 'completion_uploaded' THEN
      IF COALESCE(array_length(NEW.completion_photo_urls, 1), 0) < 1 THEN
        RAISE EXCEPTION 'At least one completion proof photo is required';
      END IF;
      RETURN NEW;
    ELSIF OLD.status IN ('deposit_paid', 'work_in_progress', 'completion_uploaded') AND NEW.status = 'disputed' THEN
      RETURN NEW;
    END IF;
  END IF;

  -- Seeker dispute transition
  IF caller_id = OLD.seeker_id THEN
    IF OLD.status IN ('deposit_paid', 'work_in_progress', 'completion_uploaded') AND NEW.status = 'disputed' THEN
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Unauthorized escrow transition from % to %', OLD.status, NEW.status;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_escrow_transition ON public.escrow_transactions;
CREATE TRIGGER trg_enforce_escrow_transition
  BEFORE UPDATE ON public.escrow_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_escrow_transition();
