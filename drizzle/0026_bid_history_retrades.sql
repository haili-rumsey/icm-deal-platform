ALTER TABLE "bids" ADD COLUMN IF NOT EXISTS "awarded_amount" numeric(16, 2);--> statement-breakpoint
ALTER TABLE "bids" ADD COLUMN IF NOT EXISTS "retraded_amount" numeric(16, 2);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "bid_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bid_id" uuid NOT NULL,
	"deal_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"event_date" date NOT NULL,
	"amount" numeric(16, 2),
	"note" text,
	"stage_before" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" text,
	CONSTRAINT "bid_events_bid_id_bids_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."bids"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "bid_events_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "bid_events_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bid_events_bid_idx" ON "bid_events" USING btree ("bid_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bid_events_deal_idx" ON "bid_events" USING btree ("deal_id");
