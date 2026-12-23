CREATE TABLE "fx_rates" (
	"currency" text PRIMARY KEY NOT NULL,
	"per_usd" numeric(24, 4) NOT NULL,
	"note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gateway_orders" ADD COLUMN "provider" text DEFAULT 'razorpay' NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_orders" ADD COLUMN "payout_currency" text;--> statement-breakpoint
ALTER TABLE "gateway_orders" ADD COLUMN "fx_rate" numeric(24, 4);--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD COLUMN "swift_code" text;--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD COLUMN "country_code" text DEFAULT 'IN' NOT NULL;