import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';
import { corsHeaders, jsonResponse } from '../_shared/paystackEscrow.ts';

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
  const vapidPublicKey = (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  const vapidPrivateKey = (Deno.env.get('VAPID_PRIVATE_KEY') || '').trim();
  const vapidSubject = (Deno.env.get('VAPID_SUBJECT') || 'mailto:support@quickfix.app').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing Supabase server configuration.' }, 500);
  }

  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse(
      {
        ok: false,
        skipped: true,
        reason: 'VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY secrets not configured yet.',
      },
      200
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

  try {
    const body = await req.json();
    const recipientUserId = String(body?.recipientUserId || '').trim();
    const title = String(body?.title || 'QuickFix Update').slice(0, 120);
    const messageBody = String(body?.body || 'You have a new notification on QuickFix.').slice(0, 260);
    const url = String(body?.url || '/messages').slice(0, 200);
    const tag = String(body?.tag || 'quickfix-push').slice(0, 80);

    if (!recipientUserId) {
      return jsonResponse({ error: 'recipientUserId is required.' }, 400);
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: subs, error: subErr } = await supabaseAdmin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', recipientUserId)
      .eq('is_active', true);

    if (subErr) {
      return jsonResponse({ error: subErr.message }, 500);
    }

    if (!subs || subs.length === 0) {
      return jsonResponse({ ok: true, sent: 0, message: 'No active push subscriptions for user.' }, 200);
    }

    const pushPayload = JSON.stringify({
      title,
      body: messageBody,
      url,
      tag,
    });

    let sent = 0;
    const expiredIds: string[] = [];

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            pushPayload
          );
          sent += 1;
        } catch (err: any) {
          const status = err?.statusCode;
          if (status === 404 || status === 410) {
            expiredIds.push(sub.id);
          } else {
            console.warn('Web push delivery warning:', status || err?.message);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await supabaseAdmin.from('push_subscriptions').delete().in('id', expiredIds);
    }

    return jsonResponse({ ok: true, sent, pruned: expiredIds.length }, 200);
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'Unexpected push error' }, 500);
  }
});
