INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('gcc_wallet', 1000) ON CONFLICT (rail) DO NOTHING;
--> statement-breakpoint
INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('bank', 1000) ON CONFLICT (rail) DO NOTHING;
--> statement-breakpoint
INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('post_office', 1000) ON CONFLICT (rail) DO NOTHING;
--> statement-breakpoint
INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('upi', 1000) ON CONFLICT (rail) DO NOTHING;
--> statement-breakpoint
INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('paytm', 1000) ON CONFLICT (rail) DO NOTHING;
--> statement-breakpoint
INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('bhim', 1000) ON CONFLICT (rail) DO NOTHING;
--> statement-breakpoint
INSERT INTO cross_border_limits (rail, daily_limit_gcc) VALUES ('crypto', 1000) ON CONFLICT (rail) DO NOTHING;
