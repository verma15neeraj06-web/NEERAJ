CREATE TABLE "bank_account_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount" numeric(24, 4) NOT NULL,
	"balance_after" numeric(24, 4) NOT NULL,
	"counterparty" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text DEFAULT 'current' NOT NULL,
	"account_number" text NOT NULL,
	"holder_name" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"balance" numeric(24, 4) DEFAULT 0 NOT NULL,
	"opened_by" uuid,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_accounts_account_number_unique" UNIQUE("account_number")
);
--> statement-breakpoint
ALTER TABLE "complaints" ADD COLUMN "category" text DEFAULT 'complaint' NOT NULL;--> statement-breakpoint
ALTER TABLE "complaints" ADD COLUMN "subject" text;--> statement-breakpoint
ALTER TABLE "complaints" ADD COLUMN "topic" text;--> statement-breakpoint
ALTER TABLE "bank_account_movements" ADD CONSTRAINT "bank_account_movements_account_id_bank_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_account_movements_account_idx" ON "bank_account_movements" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "bank_accounts_kind_idx" ON "bank_accounts" USING btree ("kind","status");