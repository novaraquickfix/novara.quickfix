// Supabase client configuration & API helpers
import { createClient } from '@supabase/supabase-js';
import { getBookingMessagePreview } from './bookingChat';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-key';

export const isSupabaseConfigured = (): boolean => {
  return (
    !!supabaseUrl &&
    supabaseUrl !== 'https://placeholder.supabase.co' &&
    !supabaseUrl.includes('placeholder') &&
    !!supabaseAnonKey &&
    supabaseAnonKey !== 'placeholder-key'
  );
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

// Database Schema Interfaces matching our Supabase SQL setup
export type UserRole = 'seeker' | 'provider' | 'admin';
export type JobStatus = 'open' | 'quoted' | 'in_progress' | 'completed' | 'cancelled' | 'disputed';
export type QuoteStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'withdrawn';
export type PaymentStatus = 'pending' | 'escrow' | 'released' | 'refunded' | 'disputed';
export type UrgencyLevel = 'immediate' | 'this-week' | 'flexible';
export type PricingModel = 'hourly' | 'fixed' | 'negotiable';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface ProfileRecord {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  phone?: string | null;
  phone_verified?: boolean;
  role: UserRole;
  country: string;
  city?: string | null;
  currency: string;
  language: string;
  onboarding_complete: boolean;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProviderProfileRecord {
  id?: string;
  user_id: string;
  business_name: string;
  bio?: string | null;
  experience_years?: number;
  service_area?: string | null;
  pricing_model?: PricingModel;
  base_price?: number;
  currency?: string;
  rating?: number;
  reviews_count?: number;
  jobs_completed?: number;
  verification_status?: VerificationStatus;
  id_verified?: boolean;
  phone_verified?: boolean;
  ghana_card_number?: string | null;
  ghana_card_image_url?: string | null;
  verified_at?: string | null;
  momo_network?: 'mtn-gh' | 'vodafone-gh' | 'tigo-gh' | null;
  momo_registered_name?: string | null;
  kyc_surname?: string | null;
  kyc_firstnames?: string | null;
  kyc_gender?: 'male' | 'female' | null;
  kyc_date_of_birth?: string | null;
  kyc_match_score?: string | null;
  kyc_provider?: string | null;
  kyc_name_matches_momo?: boolean | null;
  kyc_checked_at?: string | null;
  payout_channel?: 'mobile_money' | 'ghipss' | 'nuban' | null;
  payout_bank_name?: string | null;
  payout_bank_code?: string | null;
  payout_account_number?: string | null;
  payout_account_name?: string | null;
  paystack_recipient_code?: string | null;
  trade_license_verified?: boolean;
  is_online?: boolean;
  availability?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface JobRequestRecord {
  id?: string;
  seeker_id: string;
  category_id: string;
  title: string;
  description?: string;
  budget?: number;
  currency?: string;
  urgency?: UrgencyLevel;
  status?: JobStatus;
  location_country?: string;
  location_city?: string;
  location_area?: string;
  latitude?: number;
  longitude?: number;
  media_urls?: string[];
  quotes_count?: number;
  accepted_quote_id?: string;
  expires_at?: string;
  completed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface QuoteRecord {
  id?: string;
  job_request_id: string;
  provider_id: string;
  amount: number;
  currency?: string;
  estimated_duration?: string;
  proposal?: string;
  status?: QuoteStatus;
  seen_by_seeker?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BookingRecord {
  id?: string;
  job_request_id?: string;
  quote_id?: string;
  seeker_id: string;
  provider_id: string;
  title: string;
  amount: number;
  currency?: string;
  payment_status?: PaymentStatus;
  job_status?: JobStatus;
  scheduled_at?: string;
  started_at?: string;
  completed_at?: string;
  seeker_confirmed?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface MessageRecord {
  id?: string;
  conversation_id: string;
  sender_id: string;
  message_type?: 'text' | 'image' | 'file' | 'system';
  content?: string;
  media_url?: string;
  is_read?: boolean;
  created_at?: string;
}

// ----------------------------------------------------
// Typed API Handlers for Supabase Operations
// ----------------------------------------------------

export const api = {
  // Profiles
  async getProfile(userId: string): Promise<ProfileRecord | null> {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      console.warn('Error fetching profile:', error.message);
      return null;
    }
    return data;
  },

  async updateProfile(userId: string, updates: Partial<ProfileRecord>) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    const res = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId);
    if (res.error && updates.phone_verified !== undefined && /column|schema/i.test(res.error.message)) {
      const { phone_verified: _pv, ...safeUpdates } = updates;
      return await supabase.from('profiles').update(safeUpdates).eq('id', userId);
    }
    return res;
  },

  // Seeker Interests
  async saveSeekerInterests(userId: string, categories: string[]) {
    if (!isSupabaseConfigured() || !categories.length) return;
    const rows = categories.map((categoryId) => ({
      user_id: userId,
      category_id: categoryId,
    }));
    const { error } = await supabase
      .from('seeker_interests')
      .upsert(rows, { onConflict: 'user_id,category_id' });
    if (error) console.warn('Error saving seeker interests:', error.message);
  },

  async getProviderProfile(userId: string): Promise<ProviderProfileRecord | null> {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) return null;
    const { data, error } = await supabase
      .from('provider_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    const meta = (data as any).availability?._verification;
    return {
      ...data,
      ghana_card_number: (data as any).ghana_card_number || meta?.ghana_card_number || null,
      ghana_card_image_url: (data as any).ghana_card_image_url || meta?.ghana_card_image_url || null,
      phone_verified: (data as any).phone_verified ?? meta?.phone_verified ?? false,
    };
  },

  async getProviderCategories(providerProfileId: string): Promise<string[]> {
    if (!isSupabaseConfigured() || !isValidUuid(providerProfileId)) return [];
    const { data, error } = await supabase
      .from('provider_categories')
      .select('category_id')
      .eq('provider_id', providerProfileId);
    if (error || !data) return [];
    return data.map((row: any) => row.category_id).filter(Boolean);
  },

  async getProviderSetupSnapshot(userId: string): Promise<{
    providerProfile: ProviderProfileRecord | null;
    categories: string[];
  }> {
    const providerProfile = await api.getProviderProfile(userId);
    let categories = providerProfile?.id
      ? await api.getProviderCategories(providerProfile.id)
      : [];
    if (categories.length === 0 && Array.isArray(providerProfile?.availability?._categories)) {
      categories = providerProfile!.availability!._categories as string[];
    }
    return { providerProfile, categories };
  },

  // Provider Profile & Categories
  async saveProviderProfile(providerData: ProviderProfileRecord, categories: string[]) {
    if (!isSupabaseConfigured()) return { data: null, error: null };

    const enrichedPayload: ProviderProfileRecord = {
      ...providerData,
      availability: {
        ...(providerData.availability || {}),
        ...(categories.length > 0 ? { _categories: categories } : {}),
      },
    };
    
    // Upsert provider profile
    let { data: prov, error: provErr } = await supabase
      .from('provider_profiles')
      .upsert(enrichedPayload, { onConflict: 'user_id' })
      .select('id')
      .single();

    // Fallback if new Ghana Card columns aren't migrated yet
    if (provErr && /column|schema/i.test(provErr.message)) {
      const {
        ghana_card_number,
        ghana_card_image_url,
        phone_verified,
        verified_at,
        ...coreData
      } = enrichedPayload;
      const fallbackPayload: ProviderProfileRecord = {
        ...coreData,
        availability: {
          ...(coreData.availability || {}),
          _verification: { ghana_card_number, ghana_card_image_url, phone_verified, verified_at },
        },
      };
      const retry = await supabase
        .from('provider_profiles')
        .upsert(fallbackPayload, { onConflict: 'user_id' })
        .select('id')
        .single();
      prov = retry.data;
      provErr = retry.error;
    }

    if (provErr) {
      console.warn('Error saving provider profile:', provErr.message);
      return { data: null, error: provErr };
    }

    // Sync categories junction if categories array was supplied
    if (prov?.id && categories.length > 0) {
      await supabase.from('provider_categories').delete().eq('provider_id', prov.id);
      const catRows = categories.map((catId) => ({
        provider_id: prov.id,
        category_id: catId,
      }));
      await supabase
        .from('provider_categories')
        .upsert(catRows, { onConflict: 'provider_id,category_id' });
    }

    return { data: prov, error: null };
  },

  async verifyProviderIdentity(
    userId: string,
    payload: {
      ghana_card_number: string;
      ghana_card_image_url?: string | null;
      phone: string;
      business_name?: string;
    }
  ) {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) {
      return { error: null };
    }

    await api.updateProfile(userId, {
      phone: payload.phone,
      phone_verified: true,
    });

    const existing = await api.getProviderProfile(userId);
    const unchangedVerified =
      existing?.verification_status === 'verified' &&
      existing?.id_verified === true &&
      existing?.ghana_card_number === payload.ghana_card_number &&
      (!payload.ghana_card_image_url || existing?.ghana_card_image_url === payload.ghana_card_image_url);

    const record: ProviderProfileRecord = {
      user_id: userId,
      business_name: existing?.business_name || payload.business_name || 'Service Provider',
      ghana_card_number: payload.ghana_card_number,
      ghana_card_image_url: payload.ghana_card_image_url || existing?.ghana_card_image_url || null,
      phone_verified: true,
      id_verified: unchangedVerified,
      verification_status: unchangedVerified ? 'verified' : 'pending',
      verified_at: unchangedVerified ? (existing?.verified_at || null) : null,
      availability: existing?.availability || {},
    };

    const { error } = await api.saveProviderProfile(record, []);
    return { error };
  },

  async verifyGhanaKycWithHubtel(payload: {
    userId: string;
    ghanaCardNumber: string;
    phone: string;
    momoChannel: 'mtn-gh' | 'vodafone-gh' | 'tigo-gh';
    surname: string;
    firstnames: string;
    gender: 'male' | 'female';
    dateOfBirth: string;
    cardImageUrl?: string | null;
    businessName?: string;
  }): Promise<{
    ok: boolean;
    verified: boolean;
    configured: boolean;
    mode: string;
    momoRegisteredName?: string | null;
    cardScore?: string;
    message: string;
    error?: any;
  }> {
    if (!isSupabaseConfigured() || !isValidUuid(payload.userId)) {
      return {
        ok: true,
        verified: false,
        configured: false,
        mode: 'pending_admin_review',
        message: 'Saved locally. Connect Supabase + Hubtel secrets for live NIA & MoMo verification.',
      };
    }

    try {
      const { data, error } = await supabase.functions.invoke('hubtel-verify-kyc', {
        body: payload,
      });

      if (!error && data) {
        return data;
      }

      // Edge function might return 400/409 JSON inside FunctionsHttpError context
      const errMsg = (error as any)?.message || '';
      if (/409|already linked/i.test(errMsg)) {
        return {
          ok: false,
          verified: false,
          configured: false,
          mode: 'duplicate_card',
          message: 'This Ghana Card number is already linked to another QuickFix provider account.',
          error,
        };
      }
    } catch {
      // Fall through to pending DB submission
    }

    // Fallback: persist KYC submission in `pending` state when Edge Function isn't deployed yet
    const { error: dbErr } = await api.verifyProviderIdentity(payload.userId, {
      ghana_card_number: payload.ghanaCardNumber,
      ghana_card_image_url: payload.cardImageUrl || null,
      phone: payload.phone,
      business_name: payload.businessName,
    });

    if (dbErr && dbErr.code === '23505') {
      return {
        ok: false,
        verified: false,
        configured: false,
        mode: 'duplicate_card',
        message: 'This Ghana Card number is already linked to another QuickFix provider account.',
        error: dbErr,
      };
    }

    return {
      ok: true,
      verified: false,
      configured: false,
      mode: 'pending_admin_review',
      message:
        'Ghana Card & MoMo number submitted for QuickFix Admin review (deploy `hubtel-verify-kyc` with Hubtel API secrets for instant NIA + MoMo auto-matching).',
    };
  },

  async savePayoutAccount(
    userId: string,
    payload: {
      payout_channel: 'mobile_money' | 'ghipss' | 'nuban';
      payout_bank_name: string;
      payout_bank_code: string;
      payout_account_number: string;
      payout_account_name: string;
    }
  ) {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) {
      return { error: null };
    }
    return await supabase
      .from('provider_profiles')
      .update({
        ...payload,
        paystack_recipient_code: null, // reset so next transfer registers updated recipient
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
  },

  // Job Requests
  async createJobRequest(request: JobRequestRecord) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    return await supabase
      .from('job_requests')
      .insert(request)
      .select()
      .single();
  },

  async getOpenJobRequests(limit = 20) {
    if (!isSupabaseConfigured()) return { data: [], error: null };
    return await supabase
      .from('job_requests')
      .select(`
        *,
        category:service_categories(label, icon)
      `)
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(limit);
  },

  // Quotes
  async sendQuote(quote: QuoteRecord) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    return await supabase
      .from('quotes')
      .insert(quote)
      .select()
      .single();
  },

  async getQuotesForUser(userId: string, isProvider: boolean) {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) return { data: [], error: null };
    if (isProvider) {
      return await supabase
        .from('quotes')
        .select(`
          id, job_request_id, provider_id, amount, currency, estimated_duration, proposal, status, created_at,
          job_request:job_requests!quotes_job_request_id_fkey(id, title, seeker_id)
        `)
        .eq('provider_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
    }
    return await supabase
      .from('quotes')
      .select(`
        id, job_request_id, provider_id, amount, currency, estimated_duration, proposal, status, created_at,
        job_request:job_requests!quotes_job_request_id_fkey!inner(id, title, seeker_id),
        provider:profiles!quotes_provider_id_fkey(id, full_name)
      `)
      .eq('job_request.seeker_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
  },

  async acceptQuote(quoteId: string, jobRequestId?: string) {
    if (!isSupabaseConfigured()) return { error: null };
    const { error } = await supabase
      .from('quotes')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', quoteId);
    if (!error && jobRequestId && isValidUuid(jobRequestId)) {
      await supabase
        .from('job_requests')
        .update({ status: 'in_progress', accepted_quote_id: quoteId, updated_at: new Date().toISOString() })
        .eq('id', jobRequestId);
    }
    return { error };
  },

  async getProviderOnlineStatus(userId: string): Promise<boolean> {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) return true;
    const { data } = await supabase
      .from('provider_profiles')
      .select('is_online')
      .eq('user_id', userId)
      .maybeSingle();
    return data?.is_online ?? true;
  },

  async setProviderOnlineStatus(userId: string, isOnline: boolean) {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) return { error: null };
    return await supabase
      .from('provider_profiles')
      .update({ is_online: isOnline, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Showcase / Work Feed Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ShowcasePostRecord {
  id: string;
  provider_id: string;
  caption: string | null;
  media_urls: string[];
  media_type: 'image' | 'video' | 'mixed';
  category_id: string | null;
  location_city: string | null;
  location_country: string | null;
  likes_count: number;
  comments_count: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShowcaseCommentRecord {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Showcase API
// ─────────────────────────────────────────────────────────────────────────────

export const showcaseApi = {
  /** Fetch paginated feed — latest posts with provider info */
  async getPosts(options: { limit?: number; categoryId?: string; cursor?: string } = {}) {
    if (!isSupabaseConfigured()) return { data: null, error: new Error('Supabase not configured') };
    const { limit = 20, categoryId, cursor } = options;

    let query = supabase
      .from('showcase_posts')
      .select(`
        id, provider_id, caption, media_urls, media_type,
        category_id, location_city, location_country,
        likes_count, comments_count, created_at,
        provider:profiles(
          full_name, avatar_url, city, country
        )
      `)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (categoryId && categoryId !== 'all' && categoryId !== 'following') {
      query = query.eq('category_id', categoryId);
    }
    if (cursor) {
      query = query.lt('created_at', cursor);
    }

    const res = await query;
    if (res.error || !res.data || res.data.length === 0) return res;

    const providerIds = [...new Set(res.data.map((p: any) => p.provider_id).filter(Boolean))];
    if (providerIds.length > 0) {
      const { data: metas } = await supabase
        .from('provider_profiles')
        .select('user_id, business_name, verification_status, id_verified')
        .in('user_id', providerIds);

      const metaMap = new Map((metas || []).map((m: any) => [m.user_id, m]));
      res.data = res.data.map((p: any) => ({
        ...p,
        provider_meta: metaMap.get(p.provider_id) || null,
      }));
    }

    return res;
  },

  /** Fetch a single post by id (for realtime new-post enrichment) */
  async getPost(postId: string) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    const res = await supabase
      .from('showcase_posts')
      .select(`
        id, provider_id, caption, media_urls, media_type,
        category_id, location_city, location_country,
        likes_count, comments_count, created_at,
        provider:profiles(
          full_name, avatar_url, city, country
        )
      `)
      .eq('id', postId)
      .single();

    if (res.data?.provider_id) {
      const { data: meta } = await supabase
        .from('provider_profiles')
        .select('user_id, business_name, verification_status, id_verified')
        .eq('user_id', res.data.provider_id)
        .maybeSingle();
      (res.data as any).provider_meta = meta || null;
    }

    return res;
  },

  /** Return set of post IDs that the current user has liked */
  async getUserLikedIds(userId: string, postIds: string[]) {
    if (!isSupabaseConfigured() || !postIds.length) return { data: [] as { post_id: string }[], error: null };
    return await supabase
      .from('post_likes')
      .select('post_id')
      .eq('user_id', userId)
      .in('post_id', postIds);
  },

  /** Toggle like on a post — returns new liked state */
  async likePost(postId: string, userId: string) {
    if (!isSupabaseConfigured()) return;
    return await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
  },

  async unlikePost(postId: string, userId: string) {
    if (!isSupabaseConfigured()) return;
    return await supabase.from('post_likes').delete().match({ post_id: postId, user_id: userId });
  },

  /** Comments */
  async getComments(postId: string) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    return await supabase
      .from('post_comments')
      .select(`
        id, content, created_at,
        user:profiles!post_comments_user_id_fkey(full_name)
      `)
      .eq('post_id', postId)
      .order('created_at', { ascending: true })
      .limit(50);
  },

  async addComment(postId: string, userId: string, content: string) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    return await supabase
      .from('post_comments')
      .insert({ post_id: postId, user_id: userId, content })
      .select()
      .single();
  },

  /** Create a new post after media has been uploaded to Storage */
  async createPost(payload: {
    providerId: string;
    caption: string;
    mediaUrls: string[];
    mediaType: 'image' | 'video' | 'mixed';
    categoryId?: string;
    locationCity?: string;
    locationCountry?: string;
  }) {
    if (!isSupabaseConfigured()) return { data: null, error: null };
    return await supabase
      .from('showcase_posts')
      .insert({
        provider_id: payload.providerId,
        caption: payload.caption,
        media_urls: payload.mediaUrls,
        media_type: payload.mediaType,
        category_id: payload.categoryId || null,
        location_city: payload.locationCity || null,
        location_country: payload.locationCountry || null,
      })
      .select()
      .single();
  },

  /** Delete own post */
  async deletePost(postId: string) {
    if (!isSupabaseConfigured()) return { error: null };
    return await supabase.from('showcase_posts').delete().eq('id', postId);
  },

  /** Update post location */
  async updatePostLocation(postId: string, locationCity: string) {
    if (!isSupabaseConfigured()) return { error: null };
    return await supabase
      .from('showcase_posts')
      .update({ location_city: locationCity || null, updated_at: new Date().toISOString() })
      .eq('id', postId);
  },

  /** Sync all posts' location for a provider when changed in Settings */
  async updateProviderPostsCity(providerId: string, locationCity: string, locationCountry?: string) {
    if (!isSupabaseConfigured() || !isValidUuid(providerId)) return { error: null };
    const payload: Record<string, any> = {
      location_city: locationCity || null,
      updated_at: new Date().toISOString(),
    };
    if (locationCountry !== undefined) {
      payload.location_country = locationCountry || null;
    }
    return await supabase
      .from('showcase_posts')
      .update(payload)
      .eq('provider_id', providerId);
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Escrow System
// ─────────────────────────────────────────────────────────────────────────────

export type EscrowStatus =
  | 'pending'
  | 'deposit_paid'
  | 'work_in_progress'
  | 'completion_uploaded'
  | 'seeker_approved'
  | 'balance_paid'
  | 'released'
  | 'disputed'
  | 'refunded';

export interface EscrowTransactionRecord {
  id: string;
  job_request_id?: string;
  seeker_id: string;
  provider_id: string;
  total_amount: number;
  currency: string;
  deposit_70_amount: number;
  balance_30_amount: number;
  platform_fee_amount: number;
  provider_payout_amount: number;
  status: EscrowStatus;
  deposit_reference?: string | null;
  balance_reference?: string | null;
  payout_transfer_code?: string | null;
  payout_transfer_status?: 'pending' | 'queued' | 'success' | 'failed' | 'awaiting_bank_details' | null;
  deposit_paid_at?: string;
  work_started_at?: string;
  completion_photo_urls?: string[];
  completion_uploaded_at?: string;
  seeker_approved_at?: string;
  balance_paid_at?: string;
  payout_released_at?: string;
  job_title?: string;
  provider_name?: string;
  seeker_name?: string;
  created_at: string;
  updated_at?: string;
}

export const escrowApi = {
  create: (data: Partial<EscrowTransactionRecord>) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: null, error: new Error('Supabase not configured') });
    return supabase.from('escrow_transactions').insert(data).select().single();
  },

  getById: (id: string) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: null, error: null });
    return supabase.from('escrow_transactions').select('*').eq('id', id).single();
  },

  getForJob: (jobId: string) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: null, error: null });
    return supabase.from('escrow_transactions').select('*').eq('job_request_id', jobId).maybeSingle();
  },

  getMyEscrows: (userId: string) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: [], error: null });
    return supabase
      .from('escrow_transactions')
      .select('*')
      .or(`seeker_id.eq.${userId},provider_id.eq.${userId}`)
      .order('created_at', { ascending: false });
  },

  updateStatus: (id: string, status: EscrowStatus, extra: Partial<EscrowTransactionRecord> = {}) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ error: null });
    return supabase
      .from('escrow_transactions')
      .update({ status, updated_at: new Date().toISOString(), ...extra })
      .eq('id', id);
  },

  uploadCompletionPhotos: (id: string, urls: string[]) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ error: null });
    return supabase
      .from('escrow_transactions')
      .update({
        completion_photo_urls: urls,
        completion_uploaded_at: new Date().toISOString(),
        status: 'completion_uploaded' as EscrowStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
  },

  async verifyPaystackPayment(params: {
    escrowId: string;
    reference: string;
    paymentType: '70_deposit' | '30_balance';
    method: 'card' | 'bank_transfer' | 'ussd' | 'mobile_money';
  }): Promise<{
    data: {
      ok: boolean;
      escrow?: EscrowTransactionRecord;
      transferResult?: {
        transferCode: string | null;
        transferStatus: string;
        message: string;
      } | null;
      error?: string;
    } | null;
    error: Error | null;
  }> {
    if (!isSupabaseConfigured()) {
      return { data: null, error: new Error('Supabase not configured') };
    }
    const { data, error } = await supabase.functions.invoke('paystack-verify-escrow', {
      body: {
        action: 'verify_payment',
        escrowId: params.escrowId,
        reference: params.reference,
        paymentType: params.paymentType,
        method: params.method,
      },
    });
    if (error) {
      return { data: null, error: new Error(error.message || 'Server payment verification failed') };
    }
    if (data?.error) {
      return { data, error: new Error(data.error) };
    }
    return { data, error: null };
  },

  async retryProviderPayout(escrowId: string) {
    if (!isSupabaseConfigured()) {
      return { data: null, error: new Error('Supabase not configured') };
    }
    const { data, error } = await supabase.functions.invoke('paystack-verify-escrow', {
      body: {
        action: 'retry_payout',
        escrowId,
      },
    });
    if (error) {
      return { data: null, error: new Error(error.message || 'Failed to execute payout transfer') };
    }
    if (data?.error) {
      return { data, error: new Error(data.error) };
    }
    return { data, error: null };
  },
};

export const paymentApi = {
  recordPayment: (payment: {
    conversation_id?: string;
    escrow_id?: string;
    seeker_id?: string;
    provider_id?: string;
    amount: number;
    currency?: string;
    paystack_reference: string;
    paystack_status?: 'pending' | 'success' | 'failed';
    payment_type: '70_deposit' | '30_balance';
    method?: string;
    job_title?: string;
    metadata?: Record<string, unknown>;
  }) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: null, error: null });
    return supabase.from('payment_records').insert(payment).select().single();
  },

  getByConversation: (conversationId: string) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: [], error: null });
    return supabase
      .from('payment_records')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false });
  },

  getByEscrow: (escrowId: string) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: [], error: null });
    return supabase
      .from('payment_records')
      .select('*')
      .eq('escrow_id', escrowId)
      .order('created_at', { ascending: false });
  },

  getMyPayments: (userId: string) => {
    if (!isSupabaseConfigured()) return Promise.resolve({ data: [], error: null });
    return supabase
      .from('payment_records')
      .select('*')
      .or(`seeker_id.eq.${userId},provider_id.eq.${userId}`)
      .order('created_at', { ascending: false });
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Real-Time Messaging Helpers
// ─────────────────────────────────────────────────────────────────────────────

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isValidUuid = (id?: string | null): boolean => !!id && UUID_REGEX.test(id);

export function makeConversationId(userA: string, userB: string): string {
  return [userA, userB].sort().join('__');
}

export interface DbMessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string;
  message_type: 'text' | 'image' | 'file' | 'system';
  content: string | null;
  media_url: string | null;
  is_read: boolean;
  created_at: string;
}

export const messagesApi = {
  getMessagesForUser: (userId: string) => {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) {
      return Promise.resolve({ data: [] as DbMessageRecord[], error: null });
    }
    return supabase
      .from('messages')
      .select('*')
      .like('conversation_id', `%${userId}%`)
      .order('created_at', { ascending: true })
      .limit(500);
  },

  sendMessage: async (payload: {
    conversation_id: string;
    sender_id: string;
    message_type?: 'text' | 'image' | 'file' | 'system';
    content: string;
    media_url?: string;
  }) => {
    if (!isSupabaseConfigured() || !isValidUuid(payload.sender_id)) {
      return { data: null, error: null };
    }
    const res = await supabase
      .from('messages')
      .insert({
        conversation_id: payload.conversation_id,
        sender_id: payload.sender_id,
        message_type: payload.message_type || 'text',
        content: payload.content,
        media_url: payload.media_url || null,
      })
      .select()
      .single();

    if (!res.error && res.data) {
      const recipientId = payload.conversation_id
        .split('__')
        .find((id) => id !== payload.sender_id);
      if (recipientId && isValidUuid(recipientId)) {
        const preview = getBookingMessagePreview(payload.content) || 'Sent a new message';
        const isBookingEvent = preview !== (payload.content || '');
        supabase.functions
          .invoke('send-push-notification', {
            body: {
              recipientUserId: recipientId,
              title: isBookingEvent ? 'QuickFix Booking Update' : 'New QuickFix Message',
              body: preview,
              url: '/messages',
              tag: `msg-${payload.conversation_id}`,
            },
          })
          .catch(() => {});
      }
    }

    return res;
  },

  markConversationAsRead: async (conversationId: string, currentUserId: string) => {
    if (!isSupabaseConfigured() || !isValidUuid(currentUserId)) return { error: null };
    return await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .neq('sender_id', currentUserId)
      .eq('is_read', false);
  },

  getProfilesByIds: async (ids: string[]) => {
    const validIds = ids.filter(isValidUuid);
    if (!isSupabaseConfigured() || validIds.length === 0) {
      return { data: [] as any[], error: null };
    }
    const { data: profs, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, role')
      .in('id', validIds);

    // Also fetch provider_profiles to resolve real business_name
    const { data: provs } = await supabase
      .from('provider_profiles')
      .select('user_id, business_name')
      .in('user_id', validIds);

    const bizMap = new Map((provs || []).map((p: any) => [p.user_id, p.business_name]));
    const merged = (profs || []).map((p: any) => ({
      ...p,
      full_name: bizMap.get(p.id) || p.full_name || 'Service Provider',
      business_name: bizMap.get(p.id) || null,
    }));

    return { data: merged, error };
  },
};

export async function uploadCompletionProofFile(escrowId: string, file: File): Promise<string> {
  if (isSupabaseConfigured()) {
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `escrow-proofs/${escrowId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from('showcase-media').upload(path, file, { upsert: true });
      if (!error) {
        const { data } = supabase.storage.from('showcase-media').getPublicUrl(path);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch (err) {
      console.warn('Storage upload fallback:', err);
    }
  }
  return URL.createObjectURL(file);
}

export async function uploadChatMediaFile(conversationId: string, file: File): Promise<string> {
  if (isSupabaseConfigured()) {
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `chat-media/${conversationId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from('showcase-media').upload(path, file, { upsert: true });
      if (!error) {
        const { data } = supabase.storage.from('showcase-media').getPublicUrl(path);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch (err) {
      console.warn('Chat media upload fallback:', err);
    }
  }
  return URL.createObjectURL(file);
}

// ─────────────────────────────────────────────────────────────────────────────
// Social Loop API (Follows, Reviews & Notifications)
// ─────────────────────────────────────────────────────────────────────────────

export interface ProviderReviewRecord {
  id: string;
  escrow_id?: string | null;
  seeker_id: string;
  provider_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  seeker?: { full_name: string } | null;
}

export const socialApi = {
  getFollowedProviderIds: async (userId: string): Promise<string[]> => {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) return [];
    const { data, error } = await supabase
      .from('provider_follows')
      .select('provider_id')
      .eq('follower_id', userId);
    if (error || !data) return [];
    return data.map((r: any) => r.provider_id);
  },

  followProvider: (userId: string, providerId: string) => {
    if (!isSupabaseConfigured() || !isValidUuid(userId) || !isValidUuid(providerId)) {
      return Promise.resolve({ error: null });
    }
    return supabase
      .from('provider_follows')
      .upsert({ follower_id: userId, provider_id: providerId }, { onConflict: 'follower_id,provider_id' });
  },

  unfollowProvider: (userId: string, providerId: string) => {
    if (!isSupabaseConfigured() || !isValidUuid(userId) || !isValidUuid(providerId)) {
      return Promise.resolve({ error: null });
    }
    return supabase
      .from('provider_follows')
      .delete()
      .match({ follower_id: userId, provider_id: providerId });
  },

  submitReview: (payload: {
    escrow_id?: string;
    seeker_id: string;
    provider_id: string;
    rating: number;
    comment?: string;
  }) => {
    if (!isSupabaseConfigured() || !isValidUuid(payload.seeker_id) || !isValidUuid(payload.provider_id)) {
      return Promise.resolve({ data: null, error: null });
    }
    return supabase
      .from('reviews')
      .insert({
        escrow_id: isValidUuid(payload.escrow_id) ? payload.escrow_id : null,
        seeker_id: payload.seeker_id,
        provider_id: payload.provider_id,
        rating: payload.rating,
        comment: payload.comment || null,
      })
      .select()
      .single();
  },

  getReviewsForProvider: (providerUserId: string) => {
    if (!isSupabaseConfigured() || !isValidUuid(providerUserId)) {
      return Promise.resolve({ data: [] as ProviderReviewRecord[], error: null });
    }
    return supabase
      .from('reviews')
      .select('id, escrow_id, seeker_id, provider_id, rating, comment, created_at, seeker:profiles!reviews_seeker_id_fkey(full_name)')
      .eq('provider_id', providerUserId)
      .order('created_at', { ascending: false })
      .limit(20);
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Admin Portal API
// ─────────────────────────────────────────────────────────────────────────────

export interface AdminProviderDetail {
  id: string;
  user_id: string;
  business_name: string;
  bio: string | null;
  experience_years: number;
  service_area: string | null;
  pricing_model: PricingModel;
  base_price: number;
  currency: string;
  rating: number;
  reviews_count: number;
  jobs_completed: number;
  verification_status: VerificationStatus;
  id_verified: boolean;
  phone_verified: boolean;
  ghana_card_number: string | null;
  ghana_card_image_url: string | null;
  verified_at: string | null;
  momo_network: string | null;
  momo_registered_name: string | null;
  kyc_surname: string | null;
  kyc_firstnames: string | null;
  kyc_match_score: string | null;
  kyc_provider: string | null;
  kyc_name_matches_momo: boolean;
  payout_channel: 'mobile_money' | 'ghipss' | 'nuban' | null;
  payout_bank_name: string | null;
  payout_bank_code: string | null;
  payout_account_number: string | null;
  payout_account_name: string | null;
  paystack_recipient_code: string | null;
  is_online: boolean;
  availability: Record<string, any>;
  created_at: string;
  categories: string[];
  profile: {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    country: string | null;
    city: string | null;
    currency: string;
    is_active: boolean;
    created_at?: string;
  } | null;
}

export interface AdminDashboardSnapshot {
  providers: AdminProviderDetail[];
  escrows: EscrowTransactionRecord[];
  payments: any[];
  jobRequests: any[];
  profiles: ProfileRecord[];
  showcasePosts: any[];
  error?: string | null;
}

export const adminApi = {
  async getDashboardData(): Promise<AdminDashboardSnapshot> {
    if (!isSupabaseConfigured()) {
      return {
        providers: [],
        escrows: [],
        payments: [],
        jobRequests: [],
        profiles: [],
        showcasePosts: [],
      };
    }

    const [provRes, catRes, escRes, payRes, jobRes, profRes, postRes] = await Promise.all([
      supabase
        .from('provider_profiles')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('provider_categories').select('provider_id, category_id'),
      supabase
        .from('escrow_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('payment_records')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('job_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150),
      supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300),
      supabase
        .from('showcase_posts')
        .select('id, provider_id, caption, category_id, location_city, location_country, likes_count, comments_count, is_published, created_at')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);

    const allProfiles = (profRes.data || []) as ProfileRecord[];
    const profMap = new Map(allProfiles.map((p) => [p.id, p]));

    const catMap = new Map<string, string[]>();
    for (const c of (catRes.data || []) as { provider_id: string; category_id: string }[]) {
      const list = catMap.get(c.provider_id) || [];
      list.push(c.category_id);
      catMap.set(c.provider_id, list);
    }

    const providers: AdminProviderDetail[] = ((provRes.data || []) as any[]).map((p) => {
      const owner = profMap.get(p.user_id);
      const verMeta = p.availability?._verification;
      return {
        id: p.id,
        user_id: p.user_id,
        business_name: p.business_name || owner?.full_name || 'Service Provider',
        bio: p.bio || null,
        experience_years: Number(p.experience_years) || 0,
        service_area: p.service_area || null,
        pricing_model: p.pricing_model || 'negotiable',
        base_price: Number(p.base_price) || 0,
        currency: p.currency || owner?.currency || 'GHS',
        rating: Number(p.rating) || 5.0,
        reviews_count: Number(p.reviews_count) || 0,
        jobs_completed: Number(p.jobs_completed) || 0,
        verification_status: p.verification_status || 'unverified',
        id_verified: !!p.id_verified,
        phone_verified: !!(p.phone_verified ?? verMeta?.phone_verified ?? owner?.phone_verified),
        ghana_card_number: p.ghana_card_number || verMeta?.ghana_card_number || null,
        ghana_card_image_url: p.ghana_card_image_url || verMeta?.ghana_card_image_url || null,
        verified_at: p.verified_at || verMeta?.verified_at || null,
        momo_network: p.momo_network || null,
        momo_registered_name: p.momo_registered_name || null,
        kyc_surname: p.kyc_surname || null,
        kyc_firstnames: p.kyc_firstnames || null,
        kyc_match_score: p.kyc_match_score || null,
        kyc_provider: p.kyc_provider || null,
        kyc_name_matches_momo: !!p.kyc_name_matches_momo,
        payout_channel: p.payout_channel || null,
        payout_bank_name: p.payout_bank_name || null,
        payout_bank_code: p.payout_bank_code || null,
        payout_account_number: p.payout_account_number || null,
        payout_account_name: p.payout_account_name || null,
        paystack_recipient_code: p.paystack_recipient_code || null,
        is_online: p.is_online ?? true,
        availability: p.availability || {},
        created_at: p.created_at,
        categories: catMap.get(p.id) || [],
        profile: owner
          ? {
              id: owner.id,
              full_name: owner.full_name || 'Unnamed User',
              email: owner.email || '',
              phone: owner.phone || null,
              country: owner.country || null,
              city: owner.city || null,
              currency: owner.currency || 'GHS',
              is_active: owner.is_active ?? true,
              created_at: owner.created_at,
            }
          : null,
      };
    });

    return {
      providers,
      escrows: (escRes.data || []) as EscrowTransactionRecord[],
      payments: payRes.data || [],
      jobRequests: jobRes.data || [],
      profiles: allProfiles,
      showcasePosts: postRes.data || [],
      error: provRes.error?.message || escRes.error?.message || null,
    };
  },

  async updateProviderVerification(
    providerUserId: string,
    status: VerificationStatus
  ) {
    if (!isSupabaseConfigured() || !isValidUuid(providerUserId)) {
      return { error: null };
    }
    const isVerified = status === 'verified';
    const now = new Date().toISOString();

    let res = await supabase
      .from('provider_profiles')
      .update({
        verification_status: status,
        id_verified: isVerified,
        verified_at: isVerified ? now : null,
        updated_at: now,
      })
      .eq('user_id', providerUserId);

    if (res.error && /column|schema/i.test(res.error.message)) {
      res = await supabase
        .from('provider_profiles')
        .update({
          verification_status: status,
          id_verified: isVerified,
          updated_at: now,
        })
        .eq('user_id', providerUserId);
    }

    return { error: res.error };
  },

  async toggleAccountActive(userId: string, isActive: boolean) {
    if (!isSupabaseConfigured() || !isValidUuid(userId)) {
      return { error: null };
    }
    return await supabase
      .from('profiles')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', userId);
  },

  async resolveEscrowDispute(
    escrowId: string,
    resolution: 'released' | 'refunded'
  ) {
    if (!isSupabaseConfigured() || !isValidUuid(escrowId)) {
      return { error: null };
    }
    const now = new Date().toISOString();
    return await supabase
      .from('escrow_transactions')
      .update({
        status: resolution,
        payout_released_at: resolution === 'released' ? now : undefined,
        updated_at: now,
      })
      .eq('id', escrowId);
  },
};
