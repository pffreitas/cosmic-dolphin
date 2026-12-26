ALTER TABLE public.bookmarks
  ADD COLUMN search_revision bigint NOT NULL DEFAULT 1,
  ADD COLUMN enrichment_revision bigint NOT NULL DEFAULT 1,
  ADD COLUMN search_document_version integer NOT NULL DEFAULT 0;
ALTER TABLE public.scraped_url_contents
  ADD COLUMN search_text text,
  ADD COLUMN search_source_version uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN search_origin text NOT NULL DEFAULT 'non_article'
    CHECK (search_origin IN ('extracted_article', 'pasted_article', 'non_article')),
  ADD COLUMN active_chunk_generation uuid;
ALTER TABLE public.content_chunks ADD COLUMN source_version uuid, ADD COLUMN generation uuid;
ALTER TABLE public.text_chunks ADD COLUMN embedding_model text;
CREATE TABLE public.search_owner_revisions (
  user_id uuid PRIMARY KEY,
  revision bigint NOT NULL DEFAULT 1
);
INSERT INTO public.search_owner_revisions(user_id)
  SELECT DISTINCT user_id FROM public.bookmarks ON CONFLICT DO NOTHING;
ALTER TABLE public.search_owner_revisions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.search_advance_owner(owner_id uuid) RETURNS void
LANGUAGE sql SET search_path = public AS $$
  INSERT INTO search_owner_revisions(user_id, revision) VALUES(owner_id, 1)
  ON CONFLICT(user_id) DO UPDATE SET revision = search_owner_revisions.revision + 1;
$$;

CREATE FUNCTION public.search_enqueue_repair(bookmark_id uuid, owner_id uuid) RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM pgmq.send('bookmarks',jsonb_build_object('type','search_index_repair','data',jsonb_build_object('bookmarkId',bookmark_id,'userId',owner_id)));
END;
$$;

CREATE FUNCTION public.search_bookmark_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE dirty boolean := true;
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM search_advance_owner(OLD.user_id);
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - ARRAY['updated_at','search_revision','enrichment_revision','search_document_version','quick_access','search_document'])
      IS NOT DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['updated_at','search_revision','enrichment_revision','search_document_version','quick_access','search_document']) THEN
      RETURN NEW;
    END IF;
    NEW.search_revision := OLD.search_revision + 1;
    dirty := ROW(NEW.title,NEW.source_url,NEW.cosmic_tags,NEW.cosmic_summary,NEW.cosmic_brief_summary,NEW.user_note,NEW.metadata)
      IS DISTINCT FROM ROW(OLD.title,OLD.source_url,OLD.cosmic_tags,OLD.cosmic_summary,OLD.cosmic_brief_summary,OLD.user_note,OLD.metadata);
    IF ROW(NEW.title, NEW.source_url, NEW.cosmic_tags, NEW.cosmic_summary, NEW.cosmic_brief_summary, NEW.user_note, NEW.metadata)
      IS DISTINCT FROM ROW(OLD.title, OLD.source_url, OLD.cosmic_tags, OLD.cosmic_summary, OLD.cosmic_brief_summary, OLD.user_note, OLD.metadata) THEN
      NEW.enrichment_revision := OLD.enrichment_revision + 1;
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN PERFORM search_advance_owner(OLD.user_id); END IF;
  END IF;
  IF dirty THEN NEW.search_document_version := 0; END IF;
  PERFORM search_advance_owner(NEW.user_id);
  IF dirty AND current_setting('cosmic.search_current_writer',true) IS DISTINCT FROM 'v2' THEN PERFORM search_enqueue_repair(NEW.id,NEW.user_id); END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER search_bookmark_revision BEFORE INSERT OR UPDATE OR DELETE ON public.bookmarks
  FOR EACH ROW EXECUTE FUNCTION public.search_bookmark_revision();

CREATE FUNCTION public.search_generation_valid(source_id uuid, expected_source_version uuid, generation_id uuid, canonical_text text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=public AS $$
  WITH chunks AS (
    SELECT c.*,t.content,t.embedding,t.embedding_model,
      row_number() OVER(ORDER BY c.index,c.id)-1 expected_index,
      lag(c.end_position,1,0) OVER(ORDER BY c.index,c.id) previous_end
    FROM content_chunks c LEFT JOIN text_chunks t ON t.chunk_id=c.id
    WHERE c.scraped_content_id=source_id AND c.generation=generation_id AND c.chunk_type='text'
  )
  SELECT coalesce(count(*)>0 AND count(DISTINCT embedding_model)=1 AND max(end_position)=char_length(canonical_text)
    AND bool_and(coalesce(expected_source_version=chunks.source_version AND index=expected_index
      AND start_position>=0 AND end_position>previous_end AND end_position<=char_length(canonical_text)
      AND size=end_position-start_position AND embedding IS NOT NULL AND embedding_model IS NOT NULL
      AND vector_norm(embedding)>0 AND content=substring(canonical_text FROM start_position+1 FOR end_position-start_position)
      AND regexp_replace(substring(canonical_text FROM previous_end+1 FOR greatest(0,start_position-previous_end)),'\s','','g')='',false)),false)
  FROM chunks;
$$;

CREATE FUNCTION public.search_source_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE origin text; site_name text;
BEGIN
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  SELECT metadata #>> '{openGraph,site_name}' INTO site_name FROM bookmarks WHERE id=NEW.bookmark_id;
  origin := CASE
    WHEN NEW.metadata #>> '{extraction,provider}' = 'user_paste' THEN 'pasted_article'
    WHEN NEW.metadata #>> '{extraction,status}' = 'complete'
      AND NEW.metadata #>> '{extraction,provider}' IN ('direct','rendered','readability','firecrawl','puppeteer','article','lightpanda')
      AND coalesce(site_name,'') NOT IN ('YouTube','X (formerly Twitter)') THEN 'extracted_article'
    ELSE 'non_article' END;
  NEW.search_origin := origin;
  IF TG_OP = 'INSERT' THEN
    NEW.search_source_version := gen_random_uuid();
    NEW.active_chunk_generation := NULL;
    NEW.search_text := NULL;
  ELSIF NEW.content IS DISTINCT FROM OLD.content OR origin IS DISTINCT FROM OLD.search_origin THEN
    NEW.search_source_version := gen_random_uuid();
    NEW.active_chunk_generation := NULL;
    NEW.search_text := NULL;
  ELSE
    NEW.search_source_version := OLD.search_source_version;
    IF NEW.search_text IS DISTINCT FROM OLD.search_text AND OLD.search_text IS NOT NULL THEN
      NEW.search_source_version:=gen_random_uuid();
      NEW.active_chunk_generation:=NULL;
    END IF;
  END IF;
  IF NEW.active_chunk_generation IS NOT NULL AND NEW.active_chunk_generation IS DISTINCT FROM OLD.active_chunk_generation
    AND NOT search_generation_valid(NEW.id,NEW.search_source_version,NEW.active_chunk_generation,NEW.search_text) THEN
    RAISE EXCEPTION 'Search generation is incomplete or invalid';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER search_source_revision BEFORE INSERT OR UPDATE ON public.scraped_url_contents
  FOR EACH ROW EXECUTE FUNCTION public.search_source_revision();

CREATE FUNCTION public.search_source_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE bookmark uuid;
BEGIN
  bookmark := CASE WHEN TG_OP = 'DELETE' THEN OLD.bookmark_id ELSE NEW.bookmark_id END;
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) IS NOT DISTINCT FROM to_jsonb(OLD) THEN RETURN NEW; END IF;
  UPDATE bookmarks SET search_revision = search_revision + 1, search_document_version = 0 WHERE id = bookmark;
  PERFORM search_advance_owner(user_id) FROM bookmarks WHERE id = bookmark;
  IF current_setting('cosmic.search_current_writer',true) IS DISTINCT FROM 'v2' THEN
    PERFORM search_enqueue_repair(id,user_id) FROM bookmarks WHERE id = bookmark;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.bookmark_id IS DISTINCT FROM OLD.bookmark_id THEN
    UPDATE bookmarks SET search_revision=search_revision+1,search_document_version=0 WHERE id=OLD.bookmark_id;
    PERFORM search_advance_owner(user_id) FROM bookmarks WHERE id=OLD.bookmark_id;
    PERFORM search_enqueue_repair(id,user_id) FROM bookmarks WHERE id=OLD.bookmark_id;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER search_source_changed AFTER INSERT OR UPDATE OR DELETE ON public.scraped_url_contents
  FOR EACH ROW EXECUTE FUNCTION public.search_source_changed();

CREATE FUNCTION public.search_collection_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND ROW(NEW.name,NEW.parent_id,NEW.user_id) IS NOT DISTINCT FROM ROW(OLD.name,OLD.parent_id,OLD.user_id) THEN RETURN NEW; END IF;
  IF TG_OP <> 'INSERT' THEN PERFORM search_advance_owner(OLD.user_id); END IF;
  IF TG_OP <> 'DELETE' AND (TG_OP = 'INSERT' OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN PERFORM search_advance_owner(NEW.user_id); END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER search_collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.search_collection_changed();

CREATE FUNCTION public.search_embedding_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE chunk uuid;
BEGIN
  chunk := CASE WHEN TG_OP = 'DELETE' THEN OLD.chunk_id ELSE NEW.chunk_id END;
  IF TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  UPDATE scraped_url_contents s SET active_chunk_generation=NULL FROM content_chunks c
    WHERE c.id=chunk AND s.id=c.scraped_content_id AND s.active_chunk_generation=c.generation;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER search_embedding_changed AFTER INSERT OR UPDATE OR DELETE ON public.text_chunks
  FOR EACH ROW EXECUTE FUNCTION public.search_embedding_changed();

CREATE FUNCTION public.search_chunk_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF TG_OP='UPDATE' AND ROW(NEW.scraped_content_id,NEW.source_version,NEW.generation,NEW.start_position,NEW.end_position,NEW.index,NEW.size,NEW.chunk_type)
    IS NOT DISTINCT FROM ROW(OLD.scraped_content_id,OLD.source_version,OLD.generation,OLD.start_position,OLD.end_position,OLD.index,OLD.size,OLD.chunk_type) THEN RETURN NEW; END IF;
  IF TG_OP<>'INSERT' THEN
    UPDATE scraped_url_contents SET active_chunk_generation=NULL WHERE id=OLD.scraped_content_id AND active_chunk_generation=OLD.generation;
  END IF;
  IF TG_OP<>'DELETE' THEN
    UPDATE scraped_url_contents SET active_chunk_generation=NULL WHERE id=NEW.scraped_content_id AND active_chunk_generation=NEW.generation;
  END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER search_chunk_changed BEFORE DELETE OR UPDATE ON public.content_chunks FOR EACH ROW EXECUTE FUNCTION public.search_chunk_changed();
CREATE TRIGGER search_chunk_added AFTER INSERT ON public.content_chunks FOR EACH ROW EXECUTE FUNCTION public.search_chunk_changed();

DO $$
BEGIN
  PERFORM search_enqueue_repair(id,user_id) FROM bookmarks WHERE search_document_version=0;
END;
$$;
