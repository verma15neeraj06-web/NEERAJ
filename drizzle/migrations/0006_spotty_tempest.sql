CREATE TABLE "translations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lang" text NOT NULL,
	"source" text NOT NULL,
	"target" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "translations_lang_idx" ON "translations" USING btree ("lang");--> statement-breakpoint
CREATE INDEX "translations_lang_source_idx" ON "translations" USING btree ("lang","source");