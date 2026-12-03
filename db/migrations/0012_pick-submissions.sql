CREATE TABLE "pick_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"season" integer NOT NULL,
	"submitted_at" timestamp DEFAULT now() NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "pick_submissions_source_valid" CHECK ("pick_submissions"."source" in ('csv', 'site'))
);
--> statement-breakpoint
ALTER TABLE "pick_submissions" ADD CONSTRAINT "pick_submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pick_submissions_user_season_uidx" ON "pick_submissions" USING btree ("user_id","season");--> statement-breakpoint
-- Backfill (appended by hand to the generated file): every existing sheet counts as submitted, so
-- 2024, 2025 and production standings do not change. Only sheets saved after this migration can be drafts.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM picks p JOIN games g ON g.id = p.game_id WHERE g.season <> p.season) THEN
    RAISE EXCEPTION 'Migration 0012 stopped: a pick has a different season than its game';
  END IF;
END $$;
--> statement-breakpoint
INSERT INTO "pick_submissions" ("user_id", "season", "submitted_at", "source")
SELECT s.user_id, s.season, coalesce(max(s.at), now()), 'csv'
FROM (
  SELECT user_id, season, submitted_at AS at FROM picks
  UNION ALL
  SELECT user_id, season, NULL FROM "scorePredictions"
) s
GROUP BY s.user_id, s.season
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- merge_players, per season: when either player has a submission, ONE side's sheet (picks, score and
-- submission) is kept whole and the other side's is dropped; a site submission beats a csv one, and on a
-- tie the target keeps its own. Seasons where neither has a submission merge game by game as before.
-- (The same decision is in lib/merge-decision.ts; change both together.)
CREATE OR REPLACE FUNCTION merge_players(from_id uuid, into_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE f users%ROWTYPE; t users%ROWTYPE; dropped_p jsonb := '[]'; moved_p jsonb; dropped_s jsonb := '[]'; moved_s jsonb;
  dropped_u jsonb := '[]'; moved_u jsonb; part jsonb; rec record; loser uuid; result jsonb;
BEGIN
  IF from_id = into_id THEN RAISE EXCEPTION 'same_player'; END IF;
  PERFORM 1 FROM users WHERE id IN (from_id, into_id) ORDER BY id FOR UPDATE;
  SELECT * INTO f FROM users WHERE id = from_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO t FROM users WHERE id = into_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF f.clerk_user_id IS NOT NULL AND t.clerk_user_id IS NOT NULL THEN RAISE EXCEPTION 'both_linked'; END IF;
  FOR rec IN
    SELECT coalesce(a.season, b.season) AS season, a.source AS from_source, b.source AS into_source
    FROM (SELECT * FROM pick_submissions WHERE user_id = from_id) a
    FULL JOIN (SELECT * FROM pick_submissions WHERE user_id = into_id) b ON b.season = a.season
  LOOP
    IF rec.from_source IS NOT NULL AND (rec.into_source IS NULL OR (rec.from_source = 'site' AND rec.into_source = 'csv'))
    THEN loser := into_id; ELSE loser := from_id; END IF;
    WITH x AS (DELETE FROM picks WHERE user_id = loser AND season = rec.season RETURNING *)
      SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO part FROM x;
    dropped_p := dropped_p || part;
    WITH x AS (DELETE FROM "scorePredictions" WHERE user_id = loser AND season = rec.season RETURNING *)
      SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO part FROM x;
    dropped_s := dropped_s || part;
    WITH x AS (DELETE FROM pick_submissions WHERE user_id = loser AND season = rec.season RETURNING *)
      SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO part FROM x;
    dropped_u := dropped_u || part;
  END LOOP;
  WITH x AS (DELETE FROM picks p USING picks k WHERE p.user_id = from_id AND k.user_id = into_id
    AND k.game_id = p.game_id RETURNING p.*) SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO part FROM x;
  dropped_p := dropped_p || part;
  WITH x AS (UPDATE picks SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_p FROM x;
  WITH x AS (DELETE FROM "scorePredictions" p USING "scorePredictions" k WHERE p.user_id = from_id AND k.user_id = into_id
    AND k.season = p.season RETURNING p.*) SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO part FROM x;
  dropped_s := dropped_s || part;
  WITH x AS (UPDATE "scorePredictions" SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_s FROM x;
  WITH x AS (UPDATE pick_submissions SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_u FROM x;
  DELETE FROM users WHERE id = from_id;
  IF f.clerk_user_id IS NOT NULL THEN -- after the delete: both columns are unique
    UPDATE users SET clerk_user_id = f.clerk_user_id, email = f.email, is_admin = f.is_admin WHERE id = into_id;
  END IF;
  result := jsonb_build_object('from', to_jsonb(f), 'into', to_jsonb(t), 'movedPicks', moved_p, 'droppedPicks', dropped_p,
    'movedScores', moved_s, 'droppedScores', dropped_s, 'movedSubmissions', moved_u, 'droppedSubmissions', dropped_u);
  INSERT INTO player_merges (detail) VALUES (result);
  RETURN result;
END $$;
