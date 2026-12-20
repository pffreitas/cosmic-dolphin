-- Retries the saves the one-time backfill could not embed. Their messages failed
-- every attempt and were archived, so the archive names exactly those saves.
-- Like the backfill, they stay hidden until the new worker is deployed.
SELECT count(*)
FROM (
  SELECT DISTINCT message->'data' AS data FROM pgmq.a_bookmarks
  WHERE message->>'type' = 'search_embed_missing'
) failed CROSS JOIN LATERAL pgmq.send('bookmarks',
  jsonb_build_object('type','search_embed_missing','data',failed.data), 1800);
