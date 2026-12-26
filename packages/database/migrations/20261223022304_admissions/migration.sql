CREATE SCHEMA "admissions";
--> statement-breakpoint
CREATE TYPE "admissions"."application_source" AS ENUM('online', 'staff');--> statement-breakpoint
CREATE TYPE "admissions"."application_status" AS ENUM('submitted', 'under_review', 'waitlisted', 'offered', 'accepted', 'declined', 'rejected', 'withdrawn', 'enrolled');--> statement-breakpoint
CREATE TYPE "admissions"."intake_status" AS ENUM('draft', 'open', 'closed');--> statement-breakpoint
CREATE TABLE "admissions"."application_counters" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"last_value" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admissions"."application_counters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admissions"."application_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"from_status" "admissions"."application_status",
	"to_status" "admissions"."application_status" NOT NULL,
	"actor_user_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admissions"."application_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admissions"."application_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admissions"."application_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admissions"."applications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"intake_id" uuid NOT NULL,
	"level_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"source" "admissions"."application_source" NOT NULL,
	"status" "admissions"."application_status" DEFAULT 'submitted'::"admissions"."application_status" NOT NULL,
	"first_name" text NOT NULL,
	"middle_name" text,
	"last_name" text NOT NULL,
	"date_of_birth" date NOT NULL,
	"sex" "student"."learner_sex",
	"nationality" text,
	"residency" "student"."residency" DEFAULT 'day'::"student"."residency" NOT NULL,
	"previous_school" text,
	"guardian_first_name" text NOT NULL,
	"guardian_last_name" text NOT NULL,
	"guardian_relationship" "student"."guardian_relationship" NOT NULL,
	"guardian_phone" text NOT NULL,
	"guardian_email" text,
	"guardian_occupation" text,
	"guardian_address" text,
	"message" text,
	"offer_expires_on" date,
	"decision_note" text,
	"learner_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_applications_enrolled_check" CHECK (("status" = 'enrolled') = ("learner_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "admissions"."applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admissions"."intake_levels" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"intake_id" uuid NOT NULL,
	"level_id" uuid NOT NULL,
	"seats" integer,
	CONSTRAINT "admissions_intake_levels_seats_check" CHECK ("seats" is null or "seats" > 0)
);
--> statement-breakpoint
ALTER TABLE "admissions"."intake_levels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admissions"."intakes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" "admissions"."intake_status" DEFAULT 'draft'::"admissions"."intake_status" NOT NULL,
	"opens_on" date NOT NULL,
	"closes_on" date NOT NULL,
	"instructions" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_intakes_dates_check" CHECK ("closes_on" >= "opens_on")
);
--> statement-breakpoint
ALTER TABLE "admissions"."intakes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_application_counters_unique" ON "admissions"."application_counters" ("tenant_id","institution_id","year");--> statement-breakpoint
CREATE INDEX "admissions_application_events_idx" ON "admissions"."application_events" ("tenant_id","application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_application_tokens_hash_unique" ON "admissions"."application_tokens" ("token_hash");--> statement-breakpoint
CREATE INDEX "admissions_application_tokens_application_idx" ON "admissions"."application_tokens" ("tenant_id","application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_applications_reference_unique" ON "admissions"."applications" ("tenant_id","institution_id","reference");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_applications_child_unique" ON "admissions"."applications" ("tenant_id","intake_id",lower("first_name"),lower("last_name"),"date_of_birth") WHERE "status" not in ('declined', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_applications_learner_unique" ON "admissions"."applications" ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "admissions_applications_intake_idx" ON "admissions"."applications" ("tenant_id","intake_id","status");--> statement-breakpoint
CREATE INDEX "admissions_applications_institution_idx" ON "admissions"."applications" ("tenant_id","institution_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_intake_levels_unique" ON "admissions"."intake_levels" ("tenant_id","intake_id","level_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_intakes_name_unique" ON "admissions"."intakes" ("tenant_id","institution_id",lower("name"));--> statement-breakpoint
CREATE INDEX "admissions_intakes_status_idx" ON "admissions"."intakes" ("tenant_id","status");--> statement-breakpoint
ALTER TABLE "admissions"."application_events" ADD CONSTRAINT "application_events_application_id_applications_id_fkey" FOREIGN KEY ("application_id") REFERENCES "admissions"."applications"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admissions"."application_tokens" ADD CONSTRAINT "application_tokens_application_id_applications_id_fkey" FOREIGN KEY ("application_id") REFERENCES "admissions"."applications"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admissions"."applications" ADD CONSTRAINT "applications_intake_id_intakes_id_fkey" FOREIGN KEY ("intake_id") REFERENCES "admissions"."intakes"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "admissions"."applications" ADD CONSTRAINT "applications_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "admissions"."applications" ADD CONSTRAINT "applications_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "admissions"."intake_levels" ADD CONSTRAINT "intake_levels_intake_id_intakes_id_fkey" FOREIGN KEY ("intake_id") REFERENCES "admissions"."intakes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admissions"."intake_levels" ADD CONSTRAINT "intake_levels_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "admissions"."intakes" ADD CONSTRAINT "intakes_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE RESTRICT;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admissions"."application_counters" AS PERMISSIVE FOR ALL TO public USING ("admissions"."application_counters"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("admissions"."application_counters"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admissions"."application_events" AS PERMISSIVE FOR ALL TO public USING ("admissions"."application_events"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("admissions"."application_events"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admissions"."application_tokens" AS PERMISSIVE FOR ALL TO public USING ("admissions"."application_tokens"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("admissions"."application_tokens"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admissions"."applications" AS PERMISSIVE FOR ALL TO public USING ("admissions"."applications"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("admissions"."applications"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admissions"."intake_levels" AS PERMISSIVE FOR ALL TO public USING ("admissions"."intake_levels"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("admissions"."intake_levels"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "admissions"."intakes" AS PERMISSIVE FOR ALL TO public USING ("admissions"."intakes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("admissions"."intakes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "admissions"."application_counters" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admissions"."application_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admissions"."application_tokens" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admissions"."applications" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admissions"."intake_levels" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admissions"."intakes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA admissions TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA admissions TO athena_app;
  END IF;
END
$$;
