-- Home's generated headline and opener. Both are set or neither is, and saves
-- that predate the feature keep NULL in both.
ALTER TABLE public.bookmarks
  ADD COLUMN home_headline text,
  ADD COLUMN home_opener text,
  ADD CONSTRAINT bookmarks_home_lead_pair_check
    CHECK ((home_headline IS NULL) = (home_opener IS NULL)) NOT VALID;
