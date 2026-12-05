-- ============================================================
-- QuickFix: Work Showcase / Social Feed Tables
-- Run this in your Supabase SQL Editor
-- ============================================================

-- ── 1. Portfolio Posts ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.showcase_posts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caption         TEXT,
  media_urls      TEXT[]    NOT NULL DEFAULT '{}',   -- array of Storage public URLs
  media_type      TEXT      NOT NULL DEFAULT 'image' CHECK (media_type IN ('image','video','mixed')),
  category_id     TEXT,                               -- references service_categories.id
  location_city   TEXT,
  location_country TEXT,
  likes_count     INT       NOT NULL DEFAULT 0,
  comments_count  INT       NOT NULL DEFAULT 0,
  is_published    BOOLEAN   NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 2. Post Likes ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.post_likes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES public.showcase_posts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, user_id)   -- one like per user per post
);

-- ── 3. Post Comments ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.post_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES public.showcase_posts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content    TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 4. Indexes ─────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_showcase_posts_provider  ON public.showcase_posts(provider_id);
CREATE INDEX IF NOT EXISTS idx_showcase_posts_created   ON public.showcase_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_likes_post          ON public.post_likes(post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_post       ON public.post_comments(post_id);

-- ── 5. Auto-update updated_at trigger ─────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_showcase_posts_updated ON public.showcase_posts;
CREATE TRIGGER trg_showcase_posts_updated
  BEFORE UPDATE ON public.showcase_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 6. Auto-increment likes_count on post_likes insert/delete
CREATE OR REPLACE FUNCTION public.sync_likes_count()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.showcase_posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.showcase_posts SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_likes ON public.post_likes;
CREATE TRIGGER trg_sync_likes
  AFTER INSERT OR DELETE ON public.post_likes
  FOR EACH ROW EXECUTE FUNCTION public.sync_likes_count();

-- ── 7. Auto-increment comments_count
CREATE OR REPLACE FUNCTION public.sync_comments_count()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.showcase_posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.showcase_posts SET comments_count = GREATEST(comments_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_comments ON public.post_comments;
CREATE TRIGGER trg_sync_comments
  AFTER INSERT OR DELETE ON public.post_comments
  FOR EACH ROW EXECUTE FUNCTION public.sync_comments_count();

-- ── 8. Row Level Security ──────────────────────────────────
ALTER TABLE public.showcase_posts  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_likes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments   ENABLE ROW LEVEL SECURITY;

-- showcase_posts: anyone authenticated can read published posts
DROP POLICY IF EXISTS "read_published_posts"  ON public.showcase_posts;
CREATE POLICY "read_published_posts" ON public.showcase_posts
  FOR SELECT USING (is_published = TRUE);

-- providers can insert their own posts
DROP POLICY IF EXISTS "provider_insert_post" ON public.showcase_posts;
CREATE POLICY "provider_insert_post" ON public.showcase_posts
  FOR INSERT WITH CHECK (auth.uid() = provider_id);

-- providers can update/delete their own posts
DROP POLICY IF EXISTS "provider_manage_post" ON public.showcase_posts;
CREATE POLICY "provider_manage_post" ON public.showcase_posts
  FOR UPDATE USING (auth.uid() = provider_id);

DROP POLICY IF EXISTS "provider_delete_post" ON public.showcase_posts;
CREATE POLICY "provider_delete_post" ON public.showcase_posts
  FOR DELETE USING (auth.uid() = provider_id);

-- post_likes: authenticated users can like/unlike
DROP POLICY IF EXISTS "read_likes"   ON public.post_likes;
CREATE POLICY "read_likes"   ON public.post_likes FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "insert_like"  ON public.post_likes;
CREATE POLICY "insert_like"  ON public.post_likes FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_like"  ON public.post_likes;
CREATE POLICY "delete_like"  ON public.post_likes FOR DELETE USING (auth.uid() = user_id);

-- post_comments: authenticated users can comment
DROP POLICY IF EXISTS "read_comments"   ON public.post_comments;
CREATE POLICY "read_comments"   ON public.post_comments FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "insert_comment"  ON public.post_comments;
CREATE POLICY "insert_comment"  ON public.post_comments FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_comment"  ON public.post_comments;
CREATE POLICY "delete_comment"  ON public.post_comments FOR DELETE USING (auth.uid() = user_id);

-- ── 9. Supabase Storage bucket (run separately) ─────────────
-- In Supabase Dashboard > Storage > New bucket:
--   Name: showcase-media
--   Public: YES
--   Allowed MIME types: image/jpeg, image/png, image/webp, video/mp4, video/quicktime
--   Max file size: 50 MB

-- Or via SQL:
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'showcase-media',
  'showcase-media',
  TRUE,
  52428800,
  ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: anyone can read (public bucket)
DROP POLICY IF EXISTS "public_read_showcase" ON storage.objects;
CREATE POLICY "public_read_showcase" ON storage.objects
  FOR SELECT USING (bucket_id = 'showcase-media');

-- Authenticated users can upload
DROP POLICY IF EXISTS "auth_upload_showcase" ON storage.objects;
CREATE POLICY "auth_upload_showcase" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'showcase-media' AND auth.role() = 'authenticated');

-- Users can delete their own uploads
DROP POLICY IF EXISTS "auth_delete_showcase" ON storage.objects;
CREATE POLICY "auth_delete_showcase" ON storage.objects
  FOR DELETE USING (bucket_id = 'showcase-media' AND auth.uid()::text = (storage.foldername(name))[1]);

-- ── 10. Enable Supabase Realtime ───────────────────────────
-- Required for instant push updates of posts, likes, and comments
ALTER PUBLICATION supabase_realtime ADD TABLE public.showcase_posts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.post_likes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.post_comments;

-- ── 11. Notify PostgREST to reload schema ─────────────────
NOTIFY pgrst, 'reload schema';

   