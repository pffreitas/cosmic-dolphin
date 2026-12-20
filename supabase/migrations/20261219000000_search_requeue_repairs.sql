-- 20261204000000_search_v2 queued one repair per existing save, but migrations
-- run before the new worker is deployed. The previous worker did not know
-- 'search_index_repair' and acknowledged every message without work, so those
-- saves never got a search document. The worker deployed since handles the type
-- and skips saves that are already current, so queueing them again is safe.
DO $$
BEGIN
  PERFORM search_enqueue_repair(id,user_id) FROM bookmarks WHERE search_document_version=0;
END;
$$;
