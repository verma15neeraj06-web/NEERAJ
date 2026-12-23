CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"post" text NOT NULL,
	"salary_amount" numeric(24, 4) NOT NULL,
	"frequency" text DEFAULT 'monthly' NOT NULL,
	"serial" text NOT NULL,
	"letter_issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_serial_unique" UNIQUE("serial")
);
--> statement-breakpoint
CREATE TABLE "awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"recipient_name" text NOT NULL,
	"field" text NOT NULL,
	"amount" numeric(24, 4) NOT NULL,
	"serial" text NOT NULL,
	"coin_number" text NOT NULL,
	"signature" text DEFAULT 'Ex Site Quality Manager' NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"awarded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "awards_serial_unique" UNIQUE("serial")
);
--> statement-breakpoint
CREATE TABLE "banknotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"denomination" integer NOT NULL,
	"color" text NOT NULL,
	"serial" text NOT NULL,
	"front_key" text NOT NULL,
	"back_key" text NOT NULL,
	CONSTRAINT "banknotes_denomination_unique" UNIQUE("denomination")
);
--> statement-breakpoint
CREATE TABLE "complaints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"ledger_id" uuid,
	"reason" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "emergency_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" text NOT NULL,
	"year" integer NOT NULL,
	"amount" numeric(24, 4) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"owner_id" uuid,
	"name" text NOT NULL,
	"size" bigint NOT NULL,
	"content_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount" numeric(24, 4) NOT NULL,
	"balance_after" numeric(24, 4) NOT NULL,
	"counterparty" text,
	"note" text,
	"status" text DEFAULT 'completed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"sector" text NOT NULL,
	"country_code" text DEFAULT 'IN' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"accepts_gcc" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"gender" text DEFAULT 'other' NOT NULL,
	"age" integer,
	"occupation" text,
	"email" text NOT NULL,
	"mobile" text,
	"address" text,
	"city" text,
	"state" text,
	"country_code" text DEFAULT 'IN' NOT NULL,
	"pin_code" text,
	"nominee_name" text,
	"nominee_relation" text,
	"nominee_contact" text,
	"language" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "quality_index" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" text NOT NULL,
	"parameter_no" integer NOT NULL,
	"parameter" text NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resignations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"hourly_rate" numeric(24, 4) DEFAULT 7 NOT NULL,
	"monthly_plantation" numeric(24, 4) DEFAULT 100 NOT NULL,
	"salary_frequency" text DEFAULT 'monthly' NOT NULL,
	"reserve_percent" numeric(24, 4) DEFAULT 51 NOT NULL,
	"coin_usd" numeric(24, 4) DEFAULT 2.5 NOT NULL,
	"transfer_fee" numeric(24, 4) DEFAULT 0.01 NOT NULL,
	"account_cap" numeric(24, 4) DEFAULT 100000000 NOT NULL,
	"emergency_fund" numeric(24, 4) DEFAULT 390000000000000 NOT NULL,
	"award_fund" numeric(24, 4) DEFAULT 1000000000000 NOT NULL,
	"advance_max_percent" numeric(24, 4) DEFAULT 20 NOT NULL,
	"advance_max_months" integer DEFAULT 24 NOT NULL,
	"deduction_balance" numeric(24, 4) DEFAULT 0 NOT NULL,
	"emergency_balance" numeric(24, 4) DEFAULT 390000000000000 NOT NULL,
	"award_balance" numeric(24, 4) DEFAULT 1000000000000 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_user_id" uuid NOT NULL,
	"to_wallet_id" text NOT NULL,
	"amount" numeric(24, 4) NOT NULL,
	"fee" numeric(24, 4) DEFAULT 0 NOT NULL,
	"channel" text DEFAULT 'wallet' NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"name" text,
	"role" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"wallet_id" text NOT NULL,
	"balance" numeric(24, 4) DEFAULT 0 NOT NULL,
	"reserved" numeric(24, 4) DEFAULT 0 NOT NULL,
	"pension_balance" numeric(24, 4) DEFAULT 0 NOT NULL,
	"advance_outstanding" numeric(24, 4) DEFAULT 0 NOT NULL,
	"advance_months" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"last_living_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_plantation_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_salary_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallets_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "wallets_wallet_id_unique" UNIQUE("wallet_id")
);
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_ledger_id_ledger_id_fk" FOREIGN KEY ("ledger_id") REFERENCES "public"."ledger"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resignations" ADD CONSTRAINT "resignations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_user_idx" ON "appointments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "awards_user_idx" ON "awards" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "complaints_user_idx" ON "complaints" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "emergency_country_idx" ON "emergency_allocations" USING btree ("country_code","year");--> statement-breakpoint
CREATE INDEX "files_owner_idx" ON "files" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "files_created_idx" ON "files" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ledger_user_idx" ON "ledger" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_kind_idx" ON "ledger" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "partners_sector_idx" ON "partners" USING btree ("sector");--> statement-breakpoint
CREATE INDEX "profiles_country_idx" ON "profiles" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "profiles_state_idx" ON "profiles" USING btree ("state");--> statement-breakpoint
CREATE INDEX "quality_country_idx" ON "quality_index" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "resignations_status_idx" ON "resignations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "transfers_from_idx" ON "transfers" USING btree ("from_user_id","created_at");--> statement-breakpoint
CREATE INDEX "wallets_user_idx" ON "wallets" USING btree ("user_id");