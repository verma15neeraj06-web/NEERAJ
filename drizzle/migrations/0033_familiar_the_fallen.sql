CREATE TABLE "payment_rails" (
	"rail_id" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'not_connected' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"note" text,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_rails" ADD CONSTRAINT "payment_rails_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_rails_status_idx" ON "payment_rails" USING btree ("status");