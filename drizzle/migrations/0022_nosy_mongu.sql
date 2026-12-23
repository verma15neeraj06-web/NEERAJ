CREATE TABLE "gateway_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event" text,
	"outcome" text NOT NULL,
	"signature_ok" boolean DEFAULT false NOT NULL,
	"reference" text,
	"gateway_ref" text,
	"amount" numeric(24, 4) DEFAULT 0 NOT NULL,
	"body_bytes" integer DEFAULT 0 NOT NULL,
	"detail" text,
	"is_test" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "gateway_webhook_events_created_idx" ON "gateway_webhook_events" USING btree ("created_at");