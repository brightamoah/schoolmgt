CREATE SCHEMA "student";
--> statement-breakpoint
CREATE TYPE "student"."enrolment_status" AS ENUM('active', 'completed', 'promoted', 'repeated', 'moved', 'transferred', 'withdrawn');--> statement-breakpoint
CREATE TYPE "student"."guardian_relationship" AS ENUM('mother', 'father', 'guardian', 'grandparent', 'sibling', 'aunt_uncle', 'sponsor', 'other');--> statement-breakpoint
CREATE TYPE "student"."learner_sex" AS ENUM('female', 'male');--> statement-breakpoint
CREATE TYPE "student"."learner_status" AS ENUM('active', 'suspended', 'graduated', 'transferred', 'withdrawn', 'deceased');--> statement-breakpoint
CREATE TYPE "student"."residency" AS ENUM('day', 'boarding');--> statement-breakpoint
CREATE TABLE "student"."enrolments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"education_level_id" uuid,
	"programme_id" uuid,
	"status" "student"."enrolment_status" DEFAULT 'active'::"student"."enrolment_status" NOT NULL,
	"enrolled_on" date NOT NULL,
	"left_on" date,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_enrolments_dates_check" CHECK ("left_on" is null or "left_on" >= "enrolled_on")
);
--> statement-breakpoint
ALTER TABLE "student"."enrolments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "student"."guardians" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"title" text,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"phone" text NOT NULL,
	"alt_phone" text,
	"email" text,
	"occupation" text,
	"address" text,
	"preferred_language" text,
	"user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student"."guardians" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "student"."learner_guardians" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"guardian_id" uuid NOT NULL,
	"relationship" "student"."guardian_relationship" NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_emergency_contact" boolean DEFAULT false NOT NULL,
	"is_fee_payer" boolean DEFAULT false NOT NULL,
	"can_pick_up" boolean DEFAULT true NOT NULL,
	"lives_with" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student"."learner_guardians" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "student"."houses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student"."houses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "student"."admission_counters" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"last_value" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_admission_counters_value_check" CHECK ("last_value" >= 0)
);
--> statement-breakpoint
ALTER TABLE "student"."admission_counters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "student"."learners" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"admission_number" text NOT NULL,
	"first_name" text NOT NULL,
	"middle_name" text,
	"last_name" text NOT NULL,
	"preferred_name" text,
	"date_of_birth" date,
	"sex" "student"."learner_sex",
	"status" "student"."learner_status" DEFAULT 'active'::"student"."learner_status" NOT NULL,
	"status_reason" text,
	"admission_date" date NOT NULL,
	"left_on" date,
	"nationality" text,
	"national_id" text,
	"religion" text,
	"home_language" text,
	"residency" "student"."residency" DEFAULT 'day'::"student"."residency" NOT NULL,
	"house_id" uuid,
	"previous_school" text,
	"exam_index_number" text,
	"medical_notes" text,
	"special_needs" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_learners_nationality_check" CHECK ("nationality" is null or "nationality" ~ '^[A-Z]{2}$'),
	CONSTRAINT "student_learners_left_check" CHECK ("left_on" is null or "left_on" >= "admission_date")
);
--> statement-breakpoint
ALTER TABLE "student"."learners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "student_enrolments_one_active" ON "student"."enrolments" ("tenant_id","learner_id","academic_year_id") WHERE "status" = 'active';--> statement-breakpoint
CREATE INDEX "student_enrolments_class_idx" ON "student"."enrolments" ("tenant_id","class_group_id","status");--> statement-breakpoint
CREATE INDEX "student_enrolments_learner_idx" ON "student"."enrolments" ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "student_enrolments_year_level_idx" ON "student"."enrolments" ("tenant_id","academic_year_id","education_level_id");--> statement-breakpoint
CREATE INDEX "student_guardians_phone_idx" ON "student"."guardians" ("tenant_id","phone");--> statement-breakpoint
CREATE INDEX "student_guardians_user_idx" ON "student"."guardians" ("tenant_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_learner_guardians_unique" ON "student"."learner_guardians" ("tenant_id","learner_id","guardian_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_learner_guardians_one_primary" ON "student"."learner_guardians" ("tenant_id","learner_id") WHERE "is_primary";--> statement-breakpoint
CREATE INDEX "student_learner_guardians_guardian_idx" ON "student"."learner_guardians" ("tenant_id","guardian_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_houses_institution_code_unique" ON "student"."houses" ("tenant_id","institution_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "student_admission_counters_unique" ON "student"."admission_counters" ("tenant_id","institution_id","year");--> statement-breakpoint
CREATE UNIQUE INDEX "student_learners_admission_number_unique" ON "student"."learners" ("tenant_id","institution_id","admission_number");--> statement-breakpoint
CREATE INDEX "student_learners_institution_name_idx" ON "student"."learners" ("tenant_id","institution_id","last_name","first_name");--> statement-breakpoint
CREATE INDEX "student_learners_institution_status_idx" ON "student"."learners" ("tenant_id","institution_id","status");--> statement-breakpoint
CREATE INDEX "student_learners_house_idx" ON "student"."learners" ("house_id");--> statement-breakpoint
ALTER TABLE "student"."enrolments" ADD CONSTRAINT "enrolments_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "student"."enrolments" ADD CONSTRAINT "enrolments_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "student"."enrolments" ADD CONSTRAINT "enrolments_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "student"."enrolments" ADD CONSTRAINT "enrolments_education_level_id_education_levels_id_fkey" FOREIGN KEY ("education_level_id") REFERENCES "academic"."education_levels"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "student"."enrolments" ADD CONSTRAINT "enrolments_programme_id_programmes_id_fkey" FOREIGN KEY ("programme_id") REFERENCES "academic"."programmes"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "student"."learner_guardians" ADD CONSTRAINT "learner_guardians_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "student"."learner_guardians" ADD CONSTRAINT "learner_guardians_guardian_id_guardians_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "student"."guardians"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "student"."learners" ADD CONSTRAINT "learners_house_id_houses_id_fkey" FOREIGN KEY ("house_id") REFERENCES "student"."houses"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student"."enrolments" AS PERMISSIVE FOR ALL TO public USING ("student"."enrolments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("student"."enrolments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student"."guardians" AS PERMISSIVE FOR ALL TO public USING ("student"."guardians"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("student"."guardians"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student"."learner_guardians" AS PERMISSIVE FOR ALL TO public USING ("student"."learner_guardians"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("student"."learner_guardians"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student"."houses" AS PERMISSIVE FOR ALL TO public USING ("student"."houses"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("student"."houses"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student"."admission_counters" AS PERMISSIVE FOR ALL TO public USING ("student"."admission_counters"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("student"."admission_counters"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student"."learners" AS PERMISSIVE FOR ALL TO public USING ("student"."learners"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("student"."learners"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "student"."houses" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."learners" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."admission_counters" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."guardians" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."learner_guardians" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."enrolments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- The runtime role (no BYPASSRLS) needs access to the new schema. Skipped where the role has not
-- been created yet (fresh local databases); docs/03-data/drizzle-and-migrations.md.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA student TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA student TO athena_app;
  END IF;
END
$$;
