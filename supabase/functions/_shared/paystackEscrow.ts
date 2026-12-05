import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export interface PaystackVerifyResult {
  ok: boolean;
  status?: string;
  amountMinor?: number;
  currency?: string;
  channel?: string;
  reference?: string;
  error?: string;
}

export async function verifyPaystackTransaction(
  secretKey: string,
  reference: string
): Promise<PaystackVerifyResult> {
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.status || !payload?.data) {
    return {
      ok: false,
      error: payload?.message || `Paystack verify failed (HTTP ${res.status})`,
    };
  }

  return {
    ok: payload.data.status === 'success',
    status: payload.data.status,
    amountMinor: Number(payload.data.amount || 0),
    currency: String(payload.data.currency || '').toUpperCase(),
    channel: payload.data.channel || 'card',
    reference: payload.data.reference || reference,
    error:
      payload.data.status === 'success'
        ? undefined
        : `Paystack status is "${payload.data.status}", expected "success".`,
  };
}

function mapPaystackChannelToMethod(channel?: string): 'card' | 'bank_transfer' | 'ussd' | 'mobile_money' {
  switch ((channel || '').toLowerCase()) {
    case 'bank':
    case 'bank_transfer':
    case 'dedicated_nuban':
      return 'bank_transfer';
    case 'ussd':
      return 'ussd';
    case 'mobile_money':
      return 'mobile_money';
    default:
      return 'card';
  }
}

export async function executeProviderPayoutTransfer(
  supabaseAdmin: SupabaseClient,
  secretKey: string,
  escrow: any
): Promise<{
  transferCode: string | null;
  transferStatus: 'success' | 'queued' | 'failed' | 'awaiting_bank_details';
  message: string;
}> {
  const { data: prov } = await supabaseAdmin
    .from('provider_profiles')
    .select(
      'user_id, business_name, payout_channel, payout_bank_code, payout_account_number, payout_account_name, paystack_recipient_code, currency'
    )
    .eq('user_id', escrow.provider_id)
    .maybeSingle();

  if (!prov?.payout_account_number || !prov?.payout_bank_code) {
    await supabaseAdmin
      .from('escrow_transactions')
      .update({
        payout_transfer_status: 'awaiting_bank_details',
        updated_at: new Date().toISOString(),
      })
      .eq('id', escrow.id);

    return {
      transferCode: null,
      transferStatus: 'awaiting_bank_details',
      message: 'Provider payout account details not set yet. Funds held safely until bank/MoMo details are saved.',
    };
  }

  let recipientCode: string | null = prov.paystack_recipient_code || null;

  if (!recipientCode) {
    const recType =
      prov.payout_channel ||
      (String(escrow.currency).toUpperCase() === 'GHS' ? 'mobile_money' : 'nuban');

    const recRes = await fetch('https://api.paystack.co/transferrecipient', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: recType,
        name: prov.payout_account_name || prov.business_name || escrow.provider_name || 'QuickFix Provider',
        account_number: prov.payout_account_number,
        bank_code: prov.payout_bank_code,
        currency: String(escrow.currency || prov.currency || 'GHS').toUpperCase(),
      }),
    });

    const recPayload = await recRes.json().catch(() => null);
    if (!recRes.ok || !recPayload?.status || !recPayload?.data?.recipient_code) {
      await supabaseAdmin
        .from('escrow_transactions')
        .update({
          payout_transfer_status: 'failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', escrow.id);

      return {
        transferCode: null,
        transferStatus: 'failed',
        message: recPayload?.message || 'Could not register Paystack transfer recipient.',
      };
    }

    recipientCode = recPayload.data.recipient_code as string;
    await supabaseAdmin
      .from('provider_profiles')
      .update({ paystack_recipient_code: recipientCode, updated_at: new Date().toISOString() })
      .eq('user_id', escrow.provider_id);
  }

  const payoutMinor = Math.round(Number(escrow.provider_payout_amount || 0) * 100);
  const transferRef = `QFPAYOUT-${escrow.id.slice(0, 12).toUpperCase()}`;

  const trRes = await fetch('https://api.paystack.co/transfer', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      source: 'balance',
      amount: payoutMinor,
      recipient: recipientCode,
      reference: transferRef,
      currency: String(escrow.currency || 'GHS').toUpperCase(),
      reason: `QuickFix 98% payout for ${escrow.job_title || 'Service Job'}`,
    }),
  });

  const trPayload = await trRes.json().catch(() => null);
  if (!trRes.ok || !trPayload?.status || !trPayload?.data) {
    await supabaseAdmin
      .from('escrow_transactions')
      .update({
        payout_transfer_status: 'failed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', escrow.id);

    return {
      transferCode: null,
      transferStatus: 'failed',
      message: trPayload?.message || 'Paystack transfer initiation failed.',
    };
  }

  const psStatus = String(trPayload.data.status || '').toLowerCase();
  const mappedStatus: 'success' | 'queued' = psStatus === 'success' ? 'success' : 'queued';
  const transferCode = trPayload.data.transfer_code || transferRef;

  await supabaseAdmin
    .from('escrow_transactions')
    .update({
      status: 'released',
      payout_released_at: new Date().toISOString(),
      payout_transfer_code: transferCode,
      payout_transfer_status: mappedStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', escrow.id);

  return {
    transferCode,
    transferStatus: mappedStatus,
    message:
      mappedStatus === 'success'
        ? '98% payout transferred to provider immediately.'
        : '98% payout transfer queued with Paystack.',
  };
}

export async function processVerifiedEscrowPayment(params: {
  supabaseAdmin: SupabaseClient;
  secretKey: string;
  escrowId: string;
  paymentType: '70_deposit' | '30_balance';
  reference: string;
  methodOverride?: 'card' | 'bank_transfer' | 'ussd' | 'mobile_money';
  actorUserId?: string;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  escrow?: any;
  transferResult?: Awaited<ReturnType<typeof executeProviderPayoutTransfer>>;
  error?: string;
}> {
  const { supabaseAdmin, secretKey, escrowId, paymentType, reference, methodOverride, actorUserId } = params;

  const { data: escrow, error: escErr } = await supabaseAdmin
    .from('escrow_transactions')
    .select('*')
    .eq('id', escrowId)
    .maybeSingle();

  if (escErr || !escrow) {
    return { ok: false, httpStatus: 404, error: 'Escrow transaction not found.' };
  }

  if (actorUserId && escrow.seeker_id !== actorUserId) {
    return { ok: false, httpStatus: 403, error: 'Only the client for this escrow can pay.' };
  }

  // Idempotency guard: if already processed with this reference, return current escrow
  const { data: existingPay } = await supabaseAdmin
    .from('payment_records')
    .select('id, paystack_status')
    .eq('paystack_reference', reference)
    .maybeSingle();

  if (existingPay?.paystack_status === 'success') {
    return { ok: true, httpStatus: 200, escrow };
  }

  // Stage guard
  if (paymentType === '70_deposit' && escrow.status !== 'pending') {
    if (escrow.deposit_reference === reference || escrow.status === 'deposit_paid') {
      return { ok: true, httpStatus: 200, escrow };
    }
    return { ok: false, httpStatus: 409, error: `Cannot apply 70% deposit when stage is "${escrow.status}".` };
  }
  if (paymentType === '30_balance' && escrow.status !== 'completion_uploaded') {
    if (
      escrow.balance_reference === reference ||
      ['seeker_approved', 'balance_paid', 'released'].includes(escrow.status)
    ) {
      return { ok: true, httpStatus: 200, escrow };
    }
    return {
      ok: false,
      httpStatus: 409,
      error: `Cannot apply 30% balance when stage is "${escrow.status}". Completion proof is required first.`,
    };
  }

  // Verify transaction directly with Paystack API
  const verified = await verifyPaystackTransaction(secretKey, reference);
  if (!verified.ok) {
    return { ok: false, httpStatus: 400, error: verified.error || 'Paystack transaction verification failed.' };
  }

  const expectedMajor =
    paymentType === '70_deposit'
      ? Number(escrow.deposit_70_amount)
      : Number(escrow.balance_30_amount);
  const expectedMinor = Math.round(expectedMajor * 100);
  const expectedCurrency = String(escrow.currency || 'USD').toUpperCase();

  if (verified.currency !== expectedCurrency) {
    return {
      ok: false,
      httpStatus: 400,
      error: `Currency mismatch: Paystack charged ${verified.currency}, expected ${expectedCurrency}.`,
    };
  }

  if ((verified.amountMinor || 0) < expectedMinor - 1) {
    return {
      ok: false,
      httpStatus: 400,
      error: `Amount mismatch: Paystack paid ${(verified.amountMinor || 0) / 100}, expected ${expectedMajor}.`,
    };
  }

  const method = methodOverride || mapPaystackChannelToMethod(verified.channel);
  const now = new Date().toISOString();

  // Insert verified payment record
  await supabaseAdmin.from('payment_records').upsert(
    {
      escrow_id: escrow.id,
      seeker_id: escrow.seeker_id,
      provider_id: escrow.provider_id,
      amount: expectedMajor,
      currency: expectedCurrency,
      paystack_reference: reference,
      paystack_status: 'success',
      payment_type: paymentType,
      method,
      job_title: escrow.job_title,
      metadata: {
        verified_via: 'paystack_api',
        paystack_channel: verified.channel,
        amount_minor: verified.amountMinor,
      },
    },
    { onConflict: 'paystack_reference' }
  );

  if (paymentType === '70_deposit') {
    const { data: updated } = await supabaseAdmin
      .from('escrow_transactions')
      .update({
        status: 'deposit_paid',
        deposit_paid_at: now,
        deposit_reference: reference,
        updated_at: now,
      })
      .eq('id', escrow.id)
      .select('*')
      .single();

    return { ok: true, httpStatus: 200, escrow: updated || { ...escrow, status: 'deposit_paid', deposit_paid_at: now } };
  }

  // 30% Balance paid -> mark approved & balance_paid, then execute 98% payout transfer
  await supabaseAdmin
    .from('escrow_transactions')
    .update({
      status: 'balance_paid',
      seeker_approved_at: now,
      balance_paid_at: now,
      balance_reference: reference,
      updated_at: now,
    })
    .eq('id', escrow.id);

  const transferResult = await executeProviderPayoutTransfer(supabaseAdmin, secretKey, escrow);

  const { data: finalEscrow } = await supabaseAdmin
    .from('escrow_transactions')
    .select('*')
    .eq('id', escrow.id)
    .single();

  return {
    ok: true,
    httpStatus: 200,
    escrow: finalEscrow || escrow,
    transferResult,
  };
}
