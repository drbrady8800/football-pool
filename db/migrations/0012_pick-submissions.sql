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
INSERT INTO "pick_submissions" ("user_id", "season", "submitted_at", "source")
SELECT s.user_id, s.season, coalesce(max(s.at), now()), 'csv'
FROM (
  SELECT user_id, season, submitted_at AS at FROM picks
  UNION ALL
  SELECT user_id, season, NULL FROM "scorePredictions"
) s
GROUP BY s.user_id, s.season;
--> statement-breakpoint
-- merge_players also moves a submission: kept when the target has none for that season, dropped otherwise.
CREATE OR REPLACE FUNCTION merge_players(from_id uuid, into_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE f users%ROWTYPE; t users%ROWTYPE; dropped_p jsonb; moved_p jsonb; dropped_s jsonb; moved_s jsonb; result jsonb;
BEGIN
  IF from_id = into_id THEN RAISE EXCEPTION 'same_player'; END IF;
  PERFORM 1 FROM users WHERE id IN (from_id, into_id) ORDER BY id FOR UPDATE;
  SELECT * INTO f FROM users WHERE id = from_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO t FROM users WHERE id = into_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF f.clerk_user_id IS NOT NULL AND t.clerk_user_id IS NOT NULL THEN RAISE EXCEPTION 'both_linked'; END IF;
  WITH x AS (DELETE FROM picks p USING picks k WHERE p.user_id = from_id AND k.user_id = into_id
    AND k.game_id = p.game_id RETURNING p.*) SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO dropped_p FROM x;
  WITH x AS (UPDATE picks SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_p FROM x;
  WITH x AS (DELETE FROM "scorePredictions" p USING "scorePredictions" k WHERE p.user_id = from_id AND k.user_id = into_id
    AND k.season = p.season RETURNING p.*) SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO dropped_s FROM x;
  WITH x AS (UPDATE "scorePredictions" SET user_id = into_id WHERE user_id = from_id RETURNING id, season)
    SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') INTO moved_s FROM x;
  DELETE FROM pick_submissions p USING pick_submissions k WHERE p.user_id = from_id AND k.user_id = into_id AND k.season = p.season;
  UPDATE pick_submissions SET user_id = into_id WHERE user_id = from_id;
  DELETE FROM users WHERE id = from_id;
  IF f.clerk_user_id IS NOT NULL THEN -- after the delete: both columns are unique
    UPDATE users SET clerk_user_id = f.clerk_user_id, email = f.email, is_admin = f.is_admin WHERE id = into_id;
  END IF;
  result := jsonb_build_object('from', to_jsonb(f), 'into', to_jsonb(t), 'movedPicks', moved_p, 'droppedPicks', dropped_p,
    'movedScores', moved_s, 'droppedScores', dropped_s);
  INSERT INTO player_merges (detail) VALUES (result);
  RETURN result;
END $$;
