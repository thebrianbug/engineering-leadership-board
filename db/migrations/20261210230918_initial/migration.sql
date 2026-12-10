CREATE TABLE "companies" (
	"id" serial PRIMARY KEY,
	"ats" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"source" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_ok" date,
	"last_checked" date,
	"fail_count" integer DEFAULT 0 NOT NULL,
	"open_jobs" integer,
	"engineering_jobs" integer,
	CONSTRAINT "companies_ats_slug_key" UNIQUE("ats","slug"),
	CONSTRAINT "companies_ats_check" CHECK ("ats" in ('greenhouse', 'ashby', 'lever'))
);
--> statement-breakpoint
ALTER TABLE "companies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "postings" (
	"id" text PRIMARY KEY,
	"company_id" integer NOT NULL,
	"title" text NOT NULL,
	"location" text NOT NULL,
	"workplace" text,
	"url" text NOT NULL,
	"comp" text,
	"text" text NOT NULL,
	"text_hash" text NOT NULL,
	"posted_at" timestamp with time zone,
	"department" text,
	"role_function" text,
	"region_rank" smallint,
	"first_seen" date DEFAULT current_date NOT NULL,
	"last_seen" date DEFAULT current_date NOT NULL,
	"closed_on" date,
	"skipped_reason" text,
	"extraction" jsonb,
	"extraction_hash" text,
	"extraction_model" text,
	"extract_error" text,
	"verified_quotes" jsonb,
	"offices" jsonb
);
--> statement-breakpoint
ALTER TABLE "postings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "postings_open" ON "postings" ("closed_on") WHERE "closed_on" is null;--> statement-breakpoint
CREATE INDEX "postings_to_extract" ON "postings" ("company_id") WHERE "closed_on" is null and "skipped_reason" is null and "extraction_hash" is distinct from "text_hash";--> statement-breakpoint
ALTER TABLE "postings" ADD CONSTRAINT "postings_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id");