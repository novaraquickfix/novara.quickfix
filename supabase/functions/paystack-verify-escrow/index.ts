import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  corsHeaders,
  jsonResponse,
  processVerifiedEscrowPayment,
  executeProviderPayoutTransfer,
} from '../_shared/paystackEscrow.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const paystackSecretKey = Deno.env.get('PAYSTACK_SECRET_KEY') || '';

  if (!supabaseUrl || !serviceRoleKey || !paystackSecretKey) {
    return jsonResponse(
      { error: 'Server payment configuration missing (SUPABASE_SERVICE_ROLE_KEY / PAYSTACK_SECRET_KEY).' },
      500
    );
  }

  const authHeader = req.headers.get('Authorization') || '';
  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authErr,
  } = await supabaseUser.auth.getUser();

  if (authErr || !user) {
    return jsonResponse({ error: 'Unauthorized. Valid user session required.' }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  try {
    const body = await req.json();
    const action = body?.action || 'verify_payment';

    // Admin action: trigger or retry 98% Paystack Transfer payout for a paid escrow
    if (action === 'retry_payout') {
      const { data: callerProf } = await supabaseAdmin
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      if (callerProf?.role !== 'admin') {
        return jsonResponse({ error: 'Admin permission required to trigger payout.' }, 403);
      }

      const escrowId = String(body?.escrowId || '');
      const { data: escrow } = await supabaseAdmin
        .from('escrow_transactions')
        .select('*')
        .eq('id', escrowId)
        .maybeSingle();

      if (!escrow) {
        return jsonResponse({ error: 'Escrow not found.' }, 404);
      }
      if (!['seeker_approved', 'balance_paid', 'disputed'].includes(escrow.status)) {
        return jsonResponse({ error: `Cannot release payout from stage "${escrow.status}".` }, 409);
      }

      const transferResult = await executeProviderPayoutTransfer(supabaseAdmin, paystackSecretKey, escrow);
      const { data: updated } = await supabaseAdmin
        .from('escrow_transactions')
        .select('*')
        .eq('id', escrowId)
        .single();

      return jsonResponse({ ok: transferResult.transferStatus !== 'failed', escrow: updated, transferResult }, 200);
    }

    // Standard payment verification flow (70_deposit or 30_balance)
    const escrowId = String(body?.escrowId || '');
    const reference = String(body?.reference || '').trim();
    const paymentType = body?.paymentType === '30_balance' ? '30_balance' : '70_deposit';
    const methodOverride = body?.method;

    if (!escrowId || !reference) {
      return jsonResponse({ error: 'Missing escrowId or Paystack transaction reference.' }, 400);
    }

    const result = await processVerifiedEscrowPayment({
      supabaseAdmin,
      secretKey: paystackSecretKey,
      escrowId,
      paymentType,
      reference,
      methodOverride,
      actorUserId: user.id,
    });

    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.httpStatus);
    }

    return jsonResponse(
      {
        ok: true,
        escrow: result.escrow,
        transferResult: result.transferResult || null,
      },
      200
    );
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'Unexpected verification error' }, 500);
  }
});
