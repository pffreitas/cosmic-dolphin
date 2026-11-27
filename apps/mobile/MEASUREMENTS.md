# Mobile reading measurements

> Context: **reference** — Read-only measurement definitions and dated local observations; not current production results.

> Reference definitions and historical local observations from Save + Today's 5.
> Not current production measurements. Raw `/tmp` receipts may be unavailable.
> Use read-only reporting roles and current authorized observation windows.

## Weekly read-only measurements

Local T-10 verification on2026-11-11 passed generation, shared build, root typecheck and
explicit shared/API/worker/mobile tsc; forced serial test:db passed shared426/API380/worker10.
Mobile271 passed with one existing skip; web335 and its Accessibility173 passed. Mobile/web
lint and generated/token lint passed; API lint has85 warnings and zero errors, worker source
lint passed. The native ShareQueueTests rerun passed29 with zero failures in12.345seconds.
No old assertion or skip was changed.

The10:19UTC final numeric receipt on source manifest
`cf31b129c7dc1659200d805d25ed43a98a71c3841bea7c5888facf286aeb850f`
measured picks p95 compute21.818416ms/re-read10.906709ms (500candidates,10compute
warmups,100compute+100reread HTTP samples, nearest-rank95); content p959.917667ms and
189,010serialized bytes (20,000words,10warmups,100HTTP samples). This historical observation precedes
the final documentation fold and the marker-only native test-harness fix. Latest candidate
samples and source hashes are retained in `/tmp/T-10-receipts/proof-final/` and the
coordinator verification receipts. Its query fixtures include the corrected G-1
168-hour window under New York spring DST; earlier calendar-day/unbound receipts are
retained as failed/setup characterizations, not accepted final proof.
Retain every sample in `/tmp/T-10-receipts/final-candidate/`. Both signed preview IDs/artifact/
capability hashes and the final archive comparison are in the handback, without treating
loopback numbers, signed permissions or fictional native screens as physical/session proof.

PM supplies `$1` = Monday00:00Z week start and `$2` = next Monday00:00Z. All intervals are
half-open [start,end). Execute each SQL block as a prepared statement in a read-only transaction
with a read-only reporting role. Retain dated aggregate exports, query SHA and observation
cutoff, without raw keys, URLs, notes or an analytics SDK. UTC weeks apply to G-1/3/4/6.
G-2/5 assign each persisted pick day to the UTC week containing its own local06:00 start;
both boundaries use the row's persisted IANA zone independently, so DST days are23/25 hours.
These are eligible stored pick user-days, not app visits; a day whose slots are all hidden/deleted
still counts. Schema forbids a zero-slot row. Never reconstruct original slots from visible cards.

G-1 (`save_to_done_7d`, percent) uses every save in the week's creation cohort, including
historical null capture attribution. Count completion at or after creation and at or before exactly
168 elapsed hours (independent of the reporting session zone). Only publish a mature cohort after week end+7days; unfinished cohorts are pending.
Keep eight baseline weeks and four release weeks with the same definitions. Mutations/deletions
can remove historical read/feedback evidence; preserve aggregate snapshots and disclose this
limitation instead of implying immutable event analytics.

<!-- G-1 -->
```sql
WITH cohort AS (
  SELECT created_at, read_at FROM bookmarks
  WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
)
SELECT count(*) AS saves,
  count(*) FILTER (WHERE read_at >= created_at AND read_at <= created_at + interval '168 hours') AS done_7d,
  100.0 * count(*) FILTER (WHERE read_at >= created_at AND read_at <= created_at + interval '168 hours')
    / NULLIF(count(*), 0) AS save_to_done_7d
FROM cohort;
```

G-2 (`picks_done_per_active_day`) divides original picked bookmarks marked done in their
own [06:00,next06:00) window by all stored pick user-days in the week. A deleted bookmark
cannot be observed done; its original slot/user-day remains in the denominator.

<!-- G-2 -->
```sql
WITH days AS (
  SELECT user_id, bookmark_ids,
    (local_date + time '06:00') AT TIME ZONE time_zone AS begins,
    (local_date + 1 + time '06:00') AT TIME ZONE time_zone AS ends
  FROM daily_picks
), week AS (
  SELECT * FROM days WHERE begins >= $1::timestamptz AND begins < $2::timestamptz
), done AS (
  SELECT count(*) AS n FROM week d
  CROSS JOIN LATERAL unnest(d.bookmark_ids) AS slot(id)
  JOIN bookmarks b ON b.id = slot.id AND b.user_id = d.user_id
  WHERE b.read_at >= d.begins AND b.read_at < d.ends
)
SELECT (SELECT count(*) FROM week) AS pick_user_days, n AS done_picks,
  n::numeric / NULLIF((SELECT count(*) FROM week), 0) AS picks_done_per_active_day
FROM done;
```

G-3 (`ios_extension_pct`) counts extension-attributed iOS saves divided by all saves with
`capture_platform='ios'` in the UTC creation week. Unattributed legacy saves are excluded
from this platform denominator, not silently treated as iOS.

<!-- G-3 -->
```sql
SELECT count(*) AS ios_saves,
  count(*) FILTER (WHERE capture_source = 'ios_share_extension') AS extension_saves,
  100.0 * count(*) FILTER (WHERE capture_source = 'ios_share_extension')
    / NULLIF(count(*), 0) AS ios_extension_pct
FROM bookmarks
WHERE capture_platform = 'ios'
  AND created_at >= $1::timestamptz AND created_at < $2::timestamptz;
```

G-4 (`saves_per_active_user_week`) counts all UTC-week saves divided by the distinct union
of people who saved or marked done in that week. It counts saving/reading activity, not visits.
Export the same eight baseline and four release weeks; a zero denominator is unknown (NULL).

<!-- G-4 -->
```sql
WITH saves AS (
  SELECT user_id FROM bookmarks WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
), active AS (
  SELECT user_id FROM saves
  UNION
  SELECT user_id FROM bookmarks WHERE read_at >= $1::timestamptz AND read_at < $2::timestamptz
)
SELECT (SELECT count(*) FROM saves) AS saves, count(*) AS active_users,
  (SELECT count(*) FROM saves)::numeric / NULLIF(count(*), 0) AS saves_per_active_user_week
FROM active;
```

G-5 (`rejection_pct`) counts original slots with that owner's `not_interested` feedback
created during their pick day, divided by all originally stored slots before hides/deletion.
Undo before send creates no row and contributes zero. Other feedback kinds and late feedback
are excluded; existing-feedback deletion/history limits must accompany reporting snapshots.

<!-- G-5 -->
```sql
WITH days AS (
  SELECT user_id, bookmark_ids,
    (local_date + time '06:00') AT TIME ZONE time_zone AS begins,
    (local_date + 1 + time '06:00') AT TIME ZONE time_zone AS ends
  FROM daily_picks
), slots AS (
  SELECT d.user_id, d.begins, d.ends, slot.id FROM days d
  CROSS JOIN LATERAL unnest(d.bookmark_ids) AS slot(id)
  WHERE d.begins >= $1::timestamptz AND d.begins < $2::timestamptz
), counted AS (
  SELECT s.*, EXISTS (SELECT 1 FROM feed_feedback f
    WHERE f.user_id = s.user_id AND f.bookmark_id = s.id AND f.kind = 'not_interested'
      AND f.created_at >= s.begins AND f.created_at < s.ends) AS rejected
  FROM slots s
)
SELECT count(*) AS original_slots, count(*) FILTER (WHERE rejected) AS rejected_slots,
  100.0 * count(*) FILTER (WHERE rejected) / NULLIF(count(*), 0) AS rejection_pct
FROM counted;
```

G-6 (`queued_save_lost`) is a zero-loss guard, not a percentage. The query observes accepted
saves with queue lag strictly >86,400seconds; exactly24h is not above the limit. Add tester
failed-row reports and unreconciled client captures from the operator incident ledger, deduplicated
by capture ID where possible. Client-only rows/unuploaded captures cannot be seen by this SQL.
Any observed lag or reported failure counts as lost until explained and cleared by PM; even an
explained loss blocks wider rollout until PM explicitly clears it. Zero query rows never proves
zero end-to-end loss.

<!-- G-6 -->
```sql
WITH queued AS (
  SELECT EXTRACT(epoch FROM created_at - capture_queued_at) AS age_s
  FROM bookmarks WHERE capture_queued_at IS NOT NULL
    AND created_at >= $1::timestamptz AND created_at < $2::timestamptz
)
SELECT count(*) AS attributed_queued_saves,
  count(*) FILTER (WHERE age_s > 86400) AS observed_over_24h,
  max(age_s) AS max_queue_age_s
FROM queued;
```

The dedicated query fixtures execute these exact statements inside READ ONLY transactions,
including G-1 under a New York session across spring DST.
They prove seven-day edges, UTC edges, both DST lengths, all stored user-day/original-slot
denominators (including hidden/deleted), absent Undo feedback, platform attribution, activity
union and the strict queue-age boundary. Fictional fixture values are not baseline measurements.

