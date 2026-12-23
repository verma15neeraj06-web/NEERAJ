UPDATE settings SET daily_plantation = 4, monthly_plantation = 120 WHERE id = 'global' AND daily_plantation = 4;
--> statement-breakpoint
UPDATE settings SET monthly_plantation = daily_plantation * 30 WHERE id = 'global';
