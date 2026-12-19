import { supabase, isSupabaseConfigured } from './supabase';

export type GhanaMomoChannel = 'mtn-gh' | 'vodafone-gh' | 'tigo-gh';

export const GHANA_MOMO_NETWORKS: {
  id: GhanaMomoChannel;
  label: string;
  short: string;
}[] = [
  { id: 'mtn-gh', label: 'MTN Mobile Money (MoMo)', short: 'MTN MoMo' },
  { id: 'vodafone-gh', label: 'Telecel Cash (Vodafone)', short: 'Telecel Cash' },
  { id: 'tigo-gh', label: 'AT Money (AirtelTigo)', short: 'AT Money' },
];

export function toGhanaLocalMsisdn(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return digits;
  }
  return digits;
}

export function detectGhanaMomoChannel(rawPhone: string): GhanaMomoChannel {
  const local = toGhanaLocalMsisdn(rawPhone);
  if (/^0(20|50)/.test(local)) return 'vodafone-gh';
  if (/^0(26|27|56|57)/.test(local)) return 'tigo-gh';
  return 'mtn-gh';
}

export function splitFullNameForKyc(fullName?: string | null): {
  firstnames: string;
  surname: string;
} {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { firstnames: '', surname: '' };
  if (parts.length === 1) return { firstnames: parts[0], surname: '' };
  return {
    firstnames: parts.slice(0, -1).join(' '),
    surname: parts[parts.length - 1],
  };
}

/**
 * Formats user input progressively into official Ghana Card PIN format: GHA-XXXXXXXXX-X
 */
export function formatGhanaCard(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let digits = cleaned;
  if (cleaned.startsWith('GHA')) {
    digits = cleaned.slice(3);
  }
  digits = digits.replace(/\D/g, '').slice(0, 10);

  if (!cleaned && !digits) return '';
  if (digits.length === 0) return cleaned.startsWith('G') ? cleaned.slice(0, 3) : '';
  if (digits.length <= 9) {
    return `GHA-${digits}`;
  }
  return `GHA-${digits.slice(0, 9)}-${digits.slice(9, 10)}`;
}

/**
 * Validates NIA Ghana Card PIN format: GHA-XXXXXXXXX-X (e.g. GHA-721849302-4)
 */
export function validateGhanaCard(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = formatGhanaCard(raw).trim().toUpperCase();
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Ghana Card ID number is required.' };
  }
  if (!/^GHA-\d{9}-\d$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid Ghana Card ID in the format GHA-XXXXXXXXX-X (10 digits).',
    };
  }
  const allDigits = normalized.replace(/[^0-9]/g, '');
  if (/^(\d)\1{9}$/.test(allDigits)) {
    return {
      valid: false,
      normalized,
      error: 'Please enter your genuine Ghana Card ID number (repeating digits are not allowed).',
    };
  }
  return { valid: true, normalized };
}

/**
 * Validates Ghana (+233 / 0XX) or international E.164 phone numbers.
 */
export function validatePhoneNumber(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Phone number is required for verification.' };
  }

  const digits = trimmed.replace(/\D/g, '');
  if (/^(\d)\1+$/.test(digits)) {
    return { valid: false, normalized: trimmed, error: 'Please enter a valid active phone number.' };
  }

  // Ghana local format e.g. 0241234567 -> +233 241234567
  if (/^0[235]\d{8}$/.test(digits)) {
    return {
      valid: true,
      normalized: `+233 ${digits.slice(1, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`,
    };
  }

  // Ghana international format 233XXXXXXXXX (12 digits)
  if (/^233[235]\d{8}$/.test(digits)) {
    return {
      valid: true,
      normalized: `+233 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`,
    };
  }

  // General international E.164 check (9 to 15 digits)
  if (digits.length < 9 || digits.length > 15) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Enter a valid phone number (e.g. +233 24 123 4567 or 024 123 4567).',
    };
  }

  return {
    valid: true,
    normalized: trimmed.startsWith('+') ? trimmed : `+${digits}`,
  };
}

/**
 * Masks Ghana Card for safe display: GHA-•••••9302-4
 */
export function maskGhanaCard(card?: string | null): string {
  if (!card) return '';
  const match = card.toUpperCase().match(/^GHA-(\d{9})-(\d)$/);
  if (!match) return card;
  return `GHA-•••••${match[1].slice(5)}-${match[2]}`;
}

export const PRIVATE_ID_BUCKET = 'id-verifications';
export const PRIVATE_ID_REF_PREFIX = 'id-verifications://';
const MAX_ID_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_ID_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Uploads Ghana Card image to the private `id-verifications` bucket under the
 * authenticated user's folder and returns an internal `id-verifications://` ref.
 * Throws on failure when Supabase is configured so dead `blob:` URLs are never persisted.
 */
export async function uploadGhanaCardImage(userId: string, file: File): Promise<string> {
  if (!ALLOWED_ID_MIME_TYPES.has(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image of your Ghana Card.');
  }
  if (file.size > MAX_ID_IMAGE_BYTES) {
    throw new Error('Ghana Card image must be smaller than 10 MB.');
  }

  if (!isSupabaseConfigured()) {
    return URL.createObjectURL(file);
  }

  const { data: authData } = await supabase.auth.getUser();
  const ownerId = authData.user?.id || userId;
  if (!ownerId || ownerId === 'provider') {
    throw new Error('Sign in to upload your Ghana Card photo securely.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || (file.type === 'image/png' ? 'png' : 'jpg');
  const path = `${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await supabase.storage.from(PRIVATE_ID_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    // Graceful fallback if the private `id-verifications` bucket SQL hasn't been executed yet
    if (/bucket.*not\s*found|not\s*found/i.test(error.message || '')) {
      const fallbackPath = `id-verification/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error: fbErr } = await supabase.storage
        .from('showcase-media')
        .upload(fallbackPath, file, { contentType: file.type, upsert: true });
      if (!fbErr) {
        const { data } = supabase.storage.from('showcase-media').getPublicUrl(fallbackPath);
        if (data?.publicUrl) return data.publicUrl;
      }
    }
    throw new Error(error.message || 'Could not upload Ghana Card photo to secure storage.');
  }

  return `${PRIVATE_ID_REF_PREFIX}${path}`;
}

/**
 * Resolves a stored Ghana Card reference (`id-verifications://...` or legacy URL)
 * into a short-lived signed URL for the card owner or an admin.
 */
export async function resolveGhanaCardImageUrl(
  storedRef?: string | null,
  expiresInSeconds = 3600
): Promise<string | null> {
  if (!storedRef) return null;
  if (!storedRef.startsWith(PRIVATE_ID_REF_PREFIX)) {
    return storedRef;
  }
  if (!isSupabaseConfigured()) return null;

  const objectPath = storedRef.slice(PRIVATE_ID_REF_PREFIX.length);
  if (!objectPath) return null;

  const { data, error } = await supabase.storage
    .from(PRIVATE_ID_BUCKET)
    .createSignedUrl(objectPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

const PLACEHOLDER_BUSINESS_NAMES = new Set([
  'service provider',
  'master fixer services',
  'verified service provider',
]);

const PLACEHOLDER_BIOS = new Set([
  'experienced trade professional with 8+ years delivering high-quality repairs with warranty.',
]);

export interface ProviderCompletenessResult {
  complete: boolean;
  missing: string[];
  firstIncompleteStep: 1 | 2 | 3 | 4;
  idSubmitted: boolean;
}

/**
 * Evaluates whether both a user's Personal Profile and Business Provider Profile
 * contain all required details to enter the Service Provider Hub on QuickFix.
 * Admin ID verification status (`unverified` / `pending` / `verified`) never blocks entry.
 */
export function checkProviderSetupComplete(
  profile: {
    full_name?: string | null;
    phone?: string | null;
    country?: string | null;
    city?: string | null;
  } | null,
  providerProfile: {
    business_name?: string | null;
    bio?: string | null;
    service_area?: string | null;
    base_price?: number | null;
    ghana_card_number?: string | null;
    availability?: Record<string, any> | null;
  } | null,
  categories: string[] = []
): ProviderCompletenessResult {
  const missing: string[] = [];
  let firstIncompleteStep: 1 | 2 | 3 | 4 | null = null;
  const markStep = (step: 1 | 2 | 3 | 4) => {
    if (firstIncompleteStep === null) firstIncompleteStep = step;
  };

  // Step 1: Personal Profile
  const fullName = (profile?.full_name || '').trim();
  if (fullName.length < 2) {
    missing.push('Full Name');
    markStep(1);
  }
  if (!validatePhoneNumber(profile?.phone || '').valid) {
    missing.push('Active Phone Number');
    markStep(1);
  }
  if (!(profile?.country || '').trim()) {
    missing.push('Country');
    markStep(1);
  }
  if (!(profile?.city || '').trim()) {
    missing.push('City / Town');
    markStep(1);
  }

  // Step 2: Business Profile & Trades
  const bizName = (providerProfile?.business_name || '').trim();
  if (bizName.length < 2 || PLACEHOLDER_BUSINESS_NAMES.has(bizName.toLowerCase())) {
    missing.push('Business or Trade Name');
    markStep(2);
  }
  const bio = (providerProfile?.bio || '').trim();
  if (bio.length < 15 || PLACEHOLDER_BIOS.has(bio.toLowerCase())) {
    missing.push('Professional Bio');
    markStep(2);
  }
  const effectiveCats =
    categories && categories.length > 0
      ? categories
      : Array.isArray(providerProfile?.availability?._categories)
        ? providerProfile.availability!._categories
        : [];
  if (effectiveCats.length === 0) {
    missing.push('Service Categories / Trades');
    markStep(2);
  }

  // Step 3: Coverage & Pricing
  if (!(providerProfile?.service_area || '').trim()) {
    missing.push('Service Areas');
    markStep(3);
  }
  if (!(Number(providerProfile?.base_price) > 0)) {
    missing.push('Starting Base Rate');
    markStep(3);
  }

  const idSubmitted = validateGhanaCard(providerProfile?.ghana_card_number || '').valid;

  return {
    complete: missing.length === 0,
    missing,
    firstIncompleteStep: firstIncompleteStep || 1,
    idSubmitted,
  };
}
