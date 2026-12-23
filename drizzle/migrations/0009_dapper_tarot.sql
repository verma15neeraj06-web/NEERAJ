CREATE TABLE "cross_border_limits" (
	"rail" text PRIMARY KEY NOT NULL,
	"daily_limit_gcc" numeric(24, 4) DEFAULT 1000 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
