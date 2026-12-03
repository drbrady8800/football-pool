CREATE TABLE "cfbd_calls" (
	"month" text PRIMARY KEY NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_state" (
	"season" integer PRIMARY KEY NOT NULL,
	"claimed_at" timestamp,
	"finished_at" timestamp,
	"last_live_at" timestamp,
	"last_full_at" timestamp,
	"last_error_at" timestamp,
	"last_error" text,
	"cfbd_calls_remaining" integer
);
--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "live_status" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "period" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "clock" text;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_live_status_valid" CHECK ("games"."live_status" in ('scheduled', 'in_progress', 'completed'));