CREATE TABLE "cross_border_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"rail" text NOT NULL,
	"dest_country" text NOT NULL,
	"dest_currency" text NOT NULL,
	"gcc_amount" numeric(24, 4) NOT NULL,
	"fee" numeric(24, 4) DEFAULT 0 NOT NULL,
	"fx_rate" numeric(24, 4) NOT NULL,
	"local_amount" numeric(24, 4) NOT NULL,
	"settlement" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "dest_country" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "dest_currency" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "local_amount" numeric(24, 4);--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "fx_rate" numeric(24, 4);--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "rail" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "dest_address" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "settlement" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "settled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "bank_reference" text;--> statement-breakpoint
ALTER TABLE "cross_border_quotes" ADD CONSTRAINT "cross_border_quotes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cross_border_quotes_user_idx" ON "cross_border_quotes" USING btree ("user_id","created_at");