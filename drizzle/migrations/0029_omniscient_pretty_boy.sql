ALTER TABLE "appointments" ALTER COLUMN "salary_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "awards" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "bank_account_movements" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "bank_account_movements" ALTER COLUMN "balance_after" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "bank_accounts" ALTER COLUMN "balance" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "complaints" ALTER COLUMN "refund_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "cross_border_limits" ALTER COLUMN "daily_limit_gcc" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "cross_border_limits" ALTER COLUMN "daily_limit_gcc" SET DEFAULT 1000;--> statement-breakpoint
ALTER TABLE "cross_border_quotes" ALTER COLUMN "gcc_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "cross_border_quotes" ALTER COLUMN "fee" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "cross_border_quotes" ALTER COLUMN "fx_rate" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "cross_border_quotes" ALTER COLUMN "local_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "deposit_claims" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "emergency_allocations" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "fx_rates" ALTER COLUMN "per_usd" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "gateway_orders" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "gateway_orders" ALTER COLUMN "gateway_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "gateway_orders" ALTER COLUMN "fx_rate" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "gateway_orders" ALTER COLUMN "fee" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "gateway_webhook_events" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "ledger" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "ledger" ALTER COLUMN "balance_after" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "referrals" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "referrals" ALTER COLUMN "amount" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "salary_posts" ALTER COLUMN "salary_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "hourly_rate" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "hourly_rate" SET DEFAULT 7;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "daily_plantation" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "daily_plantation" SET DEFAULT 4;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "monthly_plantation" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "monthly_plantation" SET DEFAULT 100;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "reserve_percent" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "reserve_percent" SET DEFAULT 51;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "coin_usd" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "coin_usd" SET DEFAULT 2.5;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "transfer_fee" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "transfer_fee" SET DEFAULT 0.01;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "cross_border_daily_cap" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "cross_border_daily_cap" SET DEFAULT 5000;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "account_cap" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "account_cap" SET DEFAULT 100000000;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "emergency_fund" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "emergency_fund" SET DEFAULT 390000000000000;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "award_fund" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "award_fund" SET DEFAULT 1000000000000;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "advance_max_percent" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "advance_max_percent" SET DEFAULT 20;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "deduction_balance" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "emergency_balance" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "emergency_balance" SET DEFAULT 390000000000000;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "award_balance" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "award_balance" SET DEFAULT 1000000000000;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "referral_bonus" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "referral_bonus" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "fee" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "local_amount" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "fx_rate" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "wallets" ALTER COLUMN "balance" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "wallets" ALTER COLUMN "reserved" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "wallets" ALTER COLUMN "pension_balance" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "wallets" ALTER COLUMN "advance_outstanding" SET DATA TYPE numeric(30, 4);--> statement-breakpoint
ALTER TABLE "wallets" ALTER COLUMN "plantation_daily_override" SET DATA TYPE numeric(30, 4);