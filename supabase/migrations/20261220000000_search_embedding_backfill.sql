-- Search keeps its own columns on `bookmarks`, and writing them moved
-- `updated_at`. The feed reads `updated_at` as "this save changed recently", so
-- reindexing an old unread save made it look recent. Only a change to the save
-- itself, or an explicit write of `updated_at`, moves it now.
CREATE FUNCTION public.touch_bookmark_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE bookkeeping text[] := ARRAY['updated_at','search_revision','enrichment_revision','search_document_version','quick_access','search_document'];
BEGIN
  IF NEW.updated_at IS DISTINCT FROM OLD.updated_at
    OR (to_jsonb(NEW) - bookkeeping) IS DISTINCT FROM (to_jsonb(OLD) - bookkeeping) THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER update_bookmarks_updated_at ON public.bookmarks;
CREATE TRIGGER update_bookmarks_updated_at BEFORE UPDATE ON public.bookmarks
  FOR EACH ROW EXECUTE FUNCTION public.touch_bookmark_updated_at();

-- One-time, owner-approved purchase of the search vectors that saves older than
-- 20261204000000_search_v2 lack. It covers the one account it was approved for,
-- which is the one missing the most.
--
-- Migrations run before the new worker is deployed, and the previous worker
-- acknowledges a message type it does not know without doing anything. So the
-- messages stay hidden until the deploy is long finished: five saves after 30
-- minutes, then the rest from 40 minutes, one every four seconds.
WITH missing AS (
  SELECT b.id, b.user_id, b.created_at
  FROM public.bookmarks b JOIN public.scraped_url_contents s ON s.bookmark_id = b.id
  WHERE octet_length(s.content) > 0 AND NOT EXISTS (
    SELECT 1 FROM public.content_chunks c JOIN public.text_chunks t ON t.chunk_id = c.id
    WHERE c.scraped_content_id = s.id AND c.source_version = s.search_source_version
      AND c.generation = s.active_chunk_generation AND t.embedding IS NOT NULL)
), approved AS (
  SELECT user_id FROM missing GROUP BY user_id ORDER BY count(*) DESC, user_id LIMIT 1
), ordered AS (
  SELECT id, user_id, row_number() OVER (ORDER BY created_at DESC, id)::integer AS position
  FROM missing JOIN approved USING (user_id)
)
SELECT count(*)
FROM ordered CROSS JOIN LATERAL pgmq.send('bookmarks',
  jsonb_build_object('type','search_embed_missing','data',jsonb_build_object('bookmarkId',id,'userId',user_id)),
  CASE WHEN position <= 5 THEN 1800 ELSE 2400 + (position - 6) * 4 END);
