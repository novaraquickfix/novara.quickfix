import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  jsonResponse,
  processVerifiedEscrowPayment,
} from '../_shared/paystackEscrow.ts';

async function verifyPaystackSignature(
  secretKey: string,
  rawBody: string,
  signatureHeader: string | null
): Promise<boolean> {
  if (!signatureHeader || !secretKey) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expectedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return expectedHex.toLowerCase() === signatureHeader.trim().toLowerCase();
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const paystackSecretKey = Deno.env.get('PAYSTACK_SECRET_KEY') || '';

  if (!supabaseUrl || !serviceRoleKey || !paystackSecretKey) {
    return jsonResponse({ error: 'Webhook server configuration missing.' }, 500);
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature');

  const isAuthentic = await verifyPaystackSignature(paystackSecretKey, rawBody, signature);
  if (!isAuthentic) {
    return jsonResponse({ error: 'Invalid Paystack webhook signature.' }, 401);
  }

  const event = JSON.parse(rawBody);
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  // Handle customer charge completion (backup & asynchronous confirmation)
  if (event?.event === 'charge.success') {
    const data = event.data;
    const reference = String(data?.reference || '');
    const metadata = data?.metadata || {};
    const escrowId = String(metadata.escrow_id || '');
    const paymentType = metadata.payment_type === '30_balance' ? '30_balance' : '70_deposit';

    if (escrowId && reference) {
      await processVerifiedEscrowPayment({
        supabaseAdmin,
        secretKey: paystackSecretKey,
        escrowId,
        paymentType,
        reference,
        methodOverride: metadata.method,
      });
    }
    return jsonResponse({ received: true }, 200);
  }

  // Handle Paystack Transfer settlement webhooks (98% provider payouts)
  if (event?.event === 'transfer.success' || event?.event === 'transfer.failed' || event?.event === 'transfer.reversed') {
    const data = event.data;
    const transferCode = String(data?.transfer_code || '');
    const reference = String(data?.reference || '');

    const nextTransferStatus =
      event.event === 'transfer.success' ? 'success' : 'failed';

    let query = supabaseAdmin
      .from('escrow_transactions')
      .update({
        payout_transfer_status: nextTransferStatus,
        ...(event.event === 'transfer.success'
          ? { status: 'released', payout_released_at: new Date().toISOString() }
          : {}),
        updated_at: new Date().toISOString(),
      });

    if (transferCode) {
      query = query.eq('payout_transfer_code', transferCode);
    } else if (reference.startsWith('QFPAYOUT-')) {
      const prefix = reference.replace('QFPAYOUT-', '').toLowerCase();
      query = query.ilike('id', `${prefix}%`);
    }

    await query;
    return jsonResponse({ received: true }, 200);
  }

  return jsonResponse({ received: true, ignored: event?.event || 'unknown' }, 200);
});
