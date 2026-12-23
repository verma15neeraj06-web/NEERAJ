CREATE TABLE "gateway_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"user_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"amount" numeric(24, 4) NOT NULL,
	"gateway_amount" numeric(24, 4) NOT NULL,
	"gateway_currency" text DEFAULT 'INR' NOT NULL,
	"gateway_minor" bigint DEFAULT 0 NOT NULL,
	"fee" numeric(24, 4) DEFAULT 0 NOT NULL,
	"method" text NOT NULL,
	"payout_account_id" uuid,
	"status" text DEFAULT 'created' NOT NULL,
	"gateway_ref" text,
	"checkout_url" text,
	"note" text,
	"settled_at" timestamp with time zone,
	"ledger_id" uuid,
	"idempotency_key" text,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gateway_orders_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "payout_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"channel" text NOT NULL,
	"holder_name" text NOT NULL,
	"vpa" text,
	"account_number" text,
	"ifsc" text,
	"bank_name" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "complaints" ADD COLUMN "refund_amount" numeric(24, 4) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "complaints" ADD COLUMN "refund_ledger_id" uuid;--> statement-breakpoint
ALTER TABLE "complaints" ADD COLUMN "decision_note" text;--> statement-breakpoint
ALTER TABLE "gateway_orders" ADD CONSTRAINT "gateway_orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gateway_orders" ADD CONSTRAINT "gateway_orders_payout_account_id_payout_accounts_id_fk" FOREIGN KEY ("payout_account_id") REFERENCES "public"."payout_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gateway_orders_user_idx" ON "gateway_orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "gateway_orders_status_idx" ON "gateway_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payout_accounts_user_idx" ON "payout_accounts" USING btree ("user_id","created_at");