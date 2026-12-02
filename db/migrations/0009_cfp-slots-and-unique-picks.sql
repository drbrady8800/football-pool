LOCK TABLE "users", "games", "picks", "scorePredictions" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM picks p JOIN games g ON g.id = p.game_id WHERE g.season <> p.season) THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: a pick has a different season than its game';
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE "player_merges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merged_at" timestamp DEFAULT now() NOT NULL,
	"detail" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "cfp_slot" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "point_value" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "picks" ADD COLUMN "source" text DEFAULT 'csv' NOT NULL;--> statement-breakpoint
ALTER TABLE "scorePredictions" ADD COLUMN "source" text DEFAULT 'csv' NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_cfp_slot_range" CHECK ("games"."cfp_slot" between 1 and 11);--> statement-breakpoint
ALTER TABLE "picks" ADD CONSTRAINT "picks_source_valid" CHECK ("picks"."source" in ('csv', 'site'));--> statement-breakpoint
ALTER TABLE "scorePredictions" ADD CONSTRAINT "score_predictions_source_valid" CHECK ("scorePredictions"."source" in ('csv', 'site'));
--> statement-breakpoint
UPDATE games SET point_value = CASE WHEN name LIKE '%National Championship%' THEN 4
  WHEN name LIKE '%Semifinal%' THEN 3 WHEN name LIKE '%Quarterfinal%' THEN 2 ELSE 1 END;
--> statement-breakpoint
-- The slot rules below duplicate config/seasons/{2024,2025}.ts (a migration cannot import TS); change both together.
WITH c AS (
  SELECT g.id, g.season, g.home_team_id IS NOT NULL AS has_teams,
    (SELECT count(*) FROM picks p WHERE p.game_id = g.id) AS n,
    CASE
      WHEN g.name LIKE '%National Championship%' THEN 11
      WHEN g.season = 2024 AND g.name LIKE '%First Round%' THEN CASE
        WHEN 'Notre Dame' IN (h.name, a.name) THEN 1 WHEN 'Penn State' IN (h.name, a.name) THEN 2
        WHEN 'Texas' IN (h.name, a.name) THEN 3 WHEN 'Ohio State' IN (h.name, a.name) THEN 4 END
      WHEN g.season = 2025 AND g.name LIKE '%First Round%' THEN CASE
        WHEN 'Oklahoma' IN (h.name, a.name) THEN 1 WHEN 'Texas A&M' IN (h.name, a.name) THEN 2
        WHEN 'Ole Miss' IN (h.name, a.name) THEN 3 WHEN 'Oregon' IN (h.name, a.name) THEN 4 END
      WHEN g.season = 2024 AND g.name LIKE '%Quarterfinal%' THEN CASE
        WHEN g.name LIKE '%Fiesta Bowl%' THEN 5 WHEN g.name LIKE '%Peach Bowl%' THEN 6
        WHEN g.name LIKE '%Rose Bowl%' THEN 7 WHEN g.name LIKE '%Sugar Bowl%' THEN 8 END
      WHEN g.season = 2025 AND g.name LIKE '%Quarterfinal%' THEN CASE
        WHEN g.name LIKE '%Cotton Bowl%' THEN 5 WHEN g.name LIKE '%Orange Bowl%' THEN 6
        WHEN g.name LIKE '%Rose Bowl%' THEN 7 WHEN g.name LIKE '%Sugar Bowl%' THEN 8 END
      WHEN g.season = 2024 AND g.name LIKE '%Semifinal%' THEN CASE
        WHEN g.name LIKE '%Orange Bowl%' THEN 9 WHEN g.name LIKE '%Cotton Bowl%' THEN 10 END
      WHEN g.season = 2025 AND g.name LIKE '%Semifinal%' THEN CASE
        WHEN g.name LIKE '%Fiesta Bowl%' THEN 9 WHEN g.name LIKE '%Peach Bowl%' THEN 10 END
    END AS slot
  FROM games g LEFT JOIN teams h ON h.id = g.home_team_id LEFT JOIN teams a ON a.id = g.away_team_id
  WHERE g.name LIKE '%College Football Playoff%' AND g.season IN (2024, 2025)
), best AS (
  SELECT DISTINCT ON (season, slot) id, slot FROM c WHERE slot IS NOT NULL
  ORDER BY season, slot, n DESC, has_teams DESC, id
)
UPDATE games SET cfp_slot = best.slot FROM best WHERE games.id = best.id;
--> statement-breakpoint
DO $$ DECLARE bad text; BEGIN
  SELECT string_agg(season || ' has ' || n || ' of 11', ', ') INTO bad FROM (
    SELECT season, count(cfp_slot) AS n FROM games
    WHERE season IN (2024, 2025) AND name LIKE '%College Football Playoff%' GROUP BY season) s WHERE n <> 11;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Phase 2 migration stopped: CFP slots incomplete: %', bad; END IF;
  IF EXISTS (SELECT 1 FROM games g JOIN picks p ON p.game_id = g.id
             WHERE g.cfp_slot IS NULL AND g.name LIKE '%College Football Playoff%') THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: a CFP game with picks has no slot'; END IF;
  IF EXISTS (SELECT 1 FROM games WHERE cfp_slot IS NOT NULL AND point_value <> CASE
      WHEN cfp_slot = 11 THEN 4 WHEN cfp_slot >= 9 THEN 3 WHEN cfp_slot >= 5 THEN 2 ELSE 1 END) THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: point value does not match slot'; END IF;
END $$;
--> statement-breakpoint
DELETE FROM picks p USING (SELECT id, row_number() OVER (PARTITION BY user_id, game_id
  ORDER BY submitted_at DESC, (points_earned IS NULL), id DESC) AS rn FROM picks) d WHERE p.id = d.id AND d.rn > 1;
--> statement-breakpoint
DELETE FROM "scorePredictions" s USING (SELECT id, row_number() OVER (PARTITION BY user_id, season
  ORDER BY ctid DESC) AS rn FROM "scorePredictions") d WHERE s.id = d.id AND d.rn > 1;
--> statement-breakpoint
CREATE FUNCTION merge_players(from_id uuid, into_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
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
  DELETE FROM users WHERE id = from_id;
  IF f.clerk_user_id IS NOT NULL THEN -- after the delete: both columns are unique
    UPDATE users SET clerk_user_id = f.clerk_user_id, email = f.email, is_admin = f.is_admin WHERE id = into_id;
  END IF;
  result := jsonb_build_object('from', to_jsonb(f), 'into', to_jsonb(t), 'movedPicks', moved_p, 'droppedPicks', dropped_p,
    'movedScores', moved_s, 'droppedScores', dropped_s);
  INSERT INTO player_merges (detail) VALUES (result);
  RETURN result;
END $$;
--> statement-breakpoint
UPDATE users SET name = btrim(name, E' \t\r\n ') WHERE name <> btrim(name, E' \t\r\n ');
--> statement-breakpoint
DO $$ DECLARE m record; BEGIN
  IF EXISTS (SELECT 1 FROM users GROUP BY lower(btrim(name)) HAVING count(clerk_user_id) > 1) THEN
    RAISE EXCEPTION 'Phase 2 migration stopped: two signed-up players share a name; unlink one on /admin first'; END IF;
  FOR m IN SELECT id, keep_id FROM (
      SELECT u.id, row_number() OVER w AS rn, first_value(u.id) OVER w AS keep_id FROM (
        SELECT users.id, lower(btrim(users.name)) AS k, users.ctid AS pos, count(p.id) AS n, min(p.submitted_at) AS first_pick
        FROM users LEFT JOIN picks p ON p.user_id = users.id GROUP BY users.id) u
      WINDOW w AS (PARTITION BY k ORDER BY n DESC, first_pick NULLS LAST, pos)) ranked WHERE rn > 1
  LOOP PERFORM merge_players(m.id, m.keep_id); END LOOP;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX "games_season_cfp_slot_uidx" ON "games" USING btree ("season","cfp_slot");--> statement-breakpoint
CREATE UNIQUE INDEX "picks_user_game_uidx" ON "picks" USING btree ("user_id","game_id");--> statement-breakpoint
CREATE UNIQUE INDEX "score_predictions_user_season_uidx" ON "scorePredictions" USING btree ("user_id","season");--> statement-breakpoint
CREATE UNIQUE INDEX "users_name_lower_uidx" ON "users" USING btree (lower(btrim("name")));
