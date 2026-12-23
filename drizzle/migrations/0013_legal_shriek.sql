CREATE TABLE "session_epochs" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"valid_after" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_epochs" ADD CONSTRAINT "session_epochs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;