CREATE TABLE "consumer_data_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"upload_id" uuid NOT NULL,
	"idx" integer NOT NULL,
	"data" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumer_data_intake" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"format" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_user_id" text,
	"source_name" text,
	"source_email" text,
	"source_wallet_id" text,
	"generated_at" timestamp with time zone,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"received_from" text,
	"document" jsonb NOT NULL,
	"bytes" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "consumer_data_chunks_upload_idx" ON "consumer_data_chunks" USING btree ("upload_id","idx");--> statement-breakpoint
CREATE INDEX "consumer_data_chunks_created_idx" ON "consumer_data_chunks" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "consumer_data_intake_received_idx" ON "consumer_data_intake" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "consumer_data_intake_email_idx" ON "consumer_data_intake" USING btree ("source_email");