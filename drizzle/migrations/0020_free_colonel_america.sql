ALTER TABLE "settings" ADD COLUMN "daily_plantation" numeric(24, 4) DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "plantation_daily_override" numeric(24, 4);