CREATE TABLE "salary_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post" text NOT NULL,
	"salary_amount" numeric(24, 4) NOT NULL,
	"frequency" text DEFAULT 'weekly' NOT NULL,
	"note" text,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salary_posts_post_unique" UNIQUE("post")
);
--> statement-breakpoint
ALTER TABLE "salary_posts" ADD CONSTRAINT "salary_posts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "salary_posts_post_idx" ON "salary_posts" USING btree ("post");