import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, jsonResponse } from '../_shared/paystackEscrow.ts';

type MomoChannel = 'mtn-gh' | 'vodafone-gh' | 'tigo-gh';

function toGhanaLocalMsisdn(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return digits;
  }
  return digits;
}

function detectMomoChannel(localMsisdn: string, explicit?: string): MomoChannel {
  if (explicit === 'mtn-gh' || explicit === 'vodafone-gh' || explicit === 'tigo-gh') {
    return explicit;
  }
  if (/^0(20|50)/.test(localMsisdn)) return 'vodafone-gh';
  if (/^0(26|27|56|57)/.test(localMsisdn)) return 'tigo-gh';
  return 'mtn-gh';
}

function normalizeTokens(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Checks whether the MoMo / SIM registered name belongs to the Ghana Card holder:
 * every surname token must appear and at least one firstname token must appear.
 */
function doesMomoMatchCardName(momoName: string, surname: string, firstnames: string): boolean {
  const momoTokens = new Set(normalizeTokens(momoName));
  const surnameTokens = normalizeTokens(surname);
  const firstTokens = normalizeTokens(firstnames);
  if (momoTokens.size === 0 || surnameTokens.length === 0 || firstTokens.length === 0) {
    return false;
  }
  const allSurnameMatched = surnameTokens.every((t) => momoTokens.has(t));
  const anyFirstMatched = firstTokens.some((t) => momoTokens.has(t));
  return allSurnameMatched && anyFirstMatched;
}

function formatDateOfBirthForHubtel(raw: string): string {
  const val = String(raw || '').trim();
  // Convert HTML date input YYYY-MM-DD -> DD/MM/YYYY
  const iso = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return `${iso[3]}/${iso[2]}/${iso[1]}`;
  }
  return val;
}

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

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Supabase server configuration missing.' }, 500);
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
    const ghanaCardNumber = String(body?.ghanaCardNumber || '').trim().toUpperCase();
    const rawPhone = String(body?.phone || '').trim();
    const localMsisdn = toGhanaLocalMsisdn(rawPhone);
    const momoChannel = detectMomoChannel(localMsisdn, body?.momoChannel);
    const surname = String(body?.surname || '').trim();
    const firstnames = String(body?.firstnames || '').trim();
    const gender = body?.gender === 'female' ? 'female' : 'male';
    const dateOfBirth = formatDateOfBirthForHubtel(body?.dateOfBirth || '');
    const cardImageUrl = body?.cardImageUrl ? String(body.cardImageUrl) : null;
    const businessName = String(body?.businessName || user.user_metadata?.full_name || 'Service Provider').trim();

    if (!/^GHA-\d{9}-\d$/.test(ghanaCardNumber)) {
      return jsonResponse({ error: 'Invalid Ghana Card format (expected GHA-XXXXXXXXX-X).' }, 400);
    }
    if (!/^0\d{9}$/.test(localMsisdn)) {
      return jsonResponse({ error: 'Enter a valid 10-digit Ghana mobile number (e.g. 0241234567).' }, 400);
    }

    const hubtelApiId = (Deno.env.get('HUBTEL_API_ID') || '').trim();
    const hubtelApiKey = (Deno.env.get('HUBTEL_API_KEY') || '').trim();
    const hubtelAccountNumber = (Deno.env.get('HUBTEL_ACCOUNT_NUMBER') || '').trim();
    const useSandbox = (Deno.env.get('HUBTEL_USE_SANDBOX') || '').toLowerCase() === 'true';

    // Ensure phone is saved on profile
    await supabaseAdmin
      .from('profiles')
      .update({
        phone: `+233 ${localMsisdn.slice(1, 3)} ${localMsisdn.slice(3, 6)} ${localMsisdn.slice(6)}`,
        phone_verified: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    const { data: existingProv } = await supabaseAdmin
      .from('provider_profiles')
      .select('id, business_name, availability')
      .eq('user_id', user.id)
      .maybeSingle();

    const nowIso = new Date().toISOString();

    const saveKycRecord = async (fields: Record<string, unknown>) => {
      if (existingProv?.id) {
        const { error } = await supabaseAdmin
          .from('provider_profiles')
          .update({
            ...fields,
            updated_at: nowIso,
          })
          .eq('user_id', user.id);
        return error;
      }
      const { error } = await supabaseAdmin.from('provider_profiles').insert({
        user_id: user.id,
        business_name: businessName,
        ...fields,
        updated_at: nowIso,
      });
      return error;
    };

    // If Hubtel merchant credentials are not configured yet, save KYC details in `pending` state for Admin review
    if (!hubtelApiId || !hubtelApiKey || !hubtelAccountNumber) {
      const saveErr = await saveKycRecord({
        ghana_card_number: ghanaCardNumber,
        ghana_card_image_url: cardImageUrl,
        phone_verified: true,
        momo_network: momoChannel,
        kyc_surname: surname || null,
        kyc_firstnames: firstnames || null,
        kyc_gender: gender,
        kyc_date_of_birth: dateOfBirth || null,
        kyc_provider: 'manual',
        verification_status: 'pending',
        id_verified: false,
        verified_at: null,
        kyc_checked_at: nowIso,
      });

      if (saveErr && saveErr.code === '23505') {
        return jsonResponse(
          { error: 'This Ghana Card number is already linked to another QuickFix provider account.' },
          409
        );
      }

      return jsonResponse({
        ok: true,
        verified: false,
        configured: false,
        mode: 'pending_admin_review',
        momoChannel,
        message:
          'Ghana Card & MoMo number submitted for QuickFix Admin review. Connect HUBTEL_API_ID, HUBTEL_API_KEY & HUBTEL_ACCOUNT_NUMBER secrets for instant automated NIA + MoMo verification.',
      });
    }

    if (!surname || !firstnames || !/^\d{2}\/\d{2}\/\d{4}$/.test(dateOfBirth)) {
      return jsonResponse(
        {
          error:
            'Surname, First Name(s), and Date of Birth (DD/MM/YYYY) matching your Ghana Card are required for automated Hubtel NIA verification.',
        },
        400
      );
    }

    const baseUrl = useSandbox
      ? `https://developers.hubtel.com/sandbox/v1/rnv/v2/merchantaccount/merchants/${encodeURIComponent(hubtelAccountNumber)}`
      : `https://rnv.hubtel.com/v2/merchantaccount/merchants/${encodeURIComponent(hubtelAccountNumber)}`;

    const basicAuth = btoa(`${hubtelApiId}:${hubtelApiKey}`);
    const commonHeaders = {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    // 1) Hubtel Mobile Money Registered Name Lookup
    const momoUrl = `${baseUrl}/mobilemoney/verify?channel=${encodeURIComponent(momoChannel)}&customerMsisdn=${encodeURIComponent(localMsisdn)}`;
    const [momoRes, cardRes] = await Promise.all([
      fetch(momoUrl, { method: 'GET', headers: commonHeaders }),
      fetch(`${baseUrl}/ghanacard/verify`, {
        method: 'POST',
        headers: commonHeaders,
        body: JSON.stringify({
          ghanaCardNumber,
          surname,
          firstnames,
          gender,
          dateOfBirth,
        }),
      }),
    ]);

    const momoJson: any = await momoRes.json().catch(() => null);
    const cardJson: any = await cardRes.json().catch(() => null);

    const momoRegisteredName = String(
      momoJson?.data?.name ||
        momoJson?.data?.customerName ||
        momoJson?.data?.accountName ||
        momoJson?.name ||
        ''
    ).trim();
    const momoLookupOk = momoRes.ok && Boolean(momoRegisteredName);

    const cardIsValid =
      cardRes.ok &&
      cardJson?.responseCode === '0000' &&
      cardJson?.data?.isValid === true;
    const cardScore = String(cardJson?.data?.score || (cardIsValid ? '100%' : '0%'));

    const nameMatchesMomo =
      momoLookupOk && doesMomoMatchCardName(momoRegisteredName, surname, firstnames);

    const fullyVerified = cardIsValid && momoLookupOk && nameMatchesMomo;

    const saveErr = await saveKycRecord({
      ghana_card_number: ghanaCardNumber,
      ghana_card_image_url: cardImageUrl,
      phone_verified: true,
      momo_network: momoChannel,
      momo_registered_name: momoRegisteredName || null,
      kyc_surname: surname,
      kyc_firstnames: firstnames,
      kyc_gender: gender,
      kyc_date_of_birth: dateOfBirth,
      kyc_match_score: cardScore,
      kyc_provider: 'hubtel',
      kyc_name_matches_momo: nameMatchesMomo,
      kyc_checked_at: nowIso,
      verification_status: fullyVerified ? 'verified' : 'pending',
      id_verified: fullyVerified,
      verified_at: fullyVerified ? nowIso : null,
    });

    if (saveErr && saveErr.code === '23505') {
      return jsonResponse(
        { error: 'This Ghana Card number is already linked to another QuickFix provider account.' },
        409
      );
    }

    if (fullyVerified) {
      return jsonResponse({
        ok: true,
        verified: true,
        configured: true,
        mode: 'hubtel_verified',
        momoChannel,
        momoRegisteredName,
        cardScore,
        message: `Verified via Hubtel NIA + ${momoChannel.toUpperCase()} MoMo (${momoRegisteredName}).`,
      });
    }

    if (!cardIsValid) {
      return jsonResponse({
        ok: false,
        verified: false,
        configured: true,
        mode: 'ghana_card_mismatch',
        momoRegisteredName: momoRegisteredName || null,
        cardScore,
        message:
          cardJson?.message ||
          'Ghana Card details (PIN, Surname, First Name(s), Gender, or DOB) did not match NIA records. Saved as Pending for Admin review.',
      });
    }

    return jsonResponse({
      ok: false,
      verified: false,
      configured: true,
      mode: 'momo_name_mismatch',
      momoChannel,
      momoRegisteredName: momoRegisteredName || null,
      cardScore,
      message: momoRegisteredName
        ? `Your Ghana Card matched NIA, but the ${momoChannel.toUpperCase()} MoMo wallet is registered to "${momoRegisteredName}", which does not match "${firstnames} ${surname}".`
        : `Could not confirm a registered MoMo wallet name for ${localMsisdn} on ${momoChannel.toUpperCase()}. Saved as Pending for Admin review.`,
    });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'Unexpected Hubtel KYC error.' }, 500);
  }
});
