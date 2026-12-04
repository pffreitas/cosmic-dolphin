-- These tables were created without row-level security, and Supabase's default
-- privileges give anon and authenticated full DML on every new public table, so
-- PostgREST served their rows to anyone holding the public anon key.
--
-- Only the API, worker and save monitor use them, over DATABASE_URL as
-- `postgres`, which owns them and has BYPASSRLS. The profiles trigger on
-- auth.users is SECURITY DEFINER and runs as that owner. Web and mobile call
-- supabase-js for auth only, so no client role gets a privilege or a policy.

ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scraped_url_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmark_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmark_processing_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmark_processing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.text_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.image_chunks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.bookmarks,
  public.profiles,
  public.collections,
  public.scraped_url_contents,
  public.bookmark_likes,
  public.bookmark_processing_runs,
  public.bookmark_processing_events,
  public.content_chunks,
  public.text_chunks,
  public.image_chunks
FROM anon, authenticated;
