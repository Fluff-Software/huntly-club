-- In-app videos, starting with the "Welcome to Huntly World" tour.
--
-- The files live in the public `app-videos` bucket (or any https URL, e.g. an
-- HLS stream later). This table says which file the app plays for each slot,
-- so a new cut can go live without an app release, and nothing plays until a
-- row is active: the app ships first, the video follows.
--
-- To publish a cut: upload it to app-videos (use a new file name per cut so
-- the CDN never serves an old one), then point the row at its public URL:
--
--   insert into public.app_videos (slug, video_url, poster_url, is_active)
--   values ('intro', 'https://<project>.supabase.co/storage/v1/object/public/app-videos/intro/2027-01-v1.mp4', null, true)
--   on conflict (slug) do update
--     set video_url = excluded.video_url, poster_url = excluded.poster_url,
--         is_active = excluded.is_active, updated_at = now();

CREATE TABLE IF NOT EXISTS public.app_videos (
  slug text PRIMARY KEY,
  video_url text NOT NULL,
  poster_url text,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_videos_video_url_https CHECK (video_url ~ '^https://')
);

COMMENT ON TABLE public.app_videos IS
  'Which video the app plays for each slot (e.g. intro). Writes only via the admin app or SQL (service role).';

ALTER TABLE public.app_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Signed-in users can view active app videos" ON public.app_videos;
CREATE POLICY "Signed-in users can view active app videos"
  ON public.app_videos
  FOR SELECT
  TO authenticated
  USING (is_active);

GRANT SELECT ON public.app_videos TO authenticated;
GRANT ALL ON public.app_videos TO service_role;

-- Public bucket: the URL is all the player needs, and nothing in it is private.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'app-videos',
  'app-videos',
  true,
  209715200,
  ARRAY['video/mp4', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read for app-videos" ON storage.objects;
CREATE POLICY "Public read for app-videos"
  ON storage.objects FOR SELECT USING (bucket_id = 'app-videos');
