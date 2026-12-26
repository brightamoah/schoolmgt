CREATE SCHEMA "assessment";
--> statement-breakpoint
CREATE TYPE "assessment"."assessment_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "assessment"."component_kind" AS ENUM('class_work', 'homework', 'project', 'test', 'mid_term', 'exam', 'practical', 'other');--> statement-breakpoint
CREATE TYPE "assessment"."grading_preset" AS ENUM('ghana_wassce', 'ghana_bece', 'ghana_standards', 'letter', 'gpa_4', 'custom');--> statement-breakpoint
CREATE TYPE "assessment"."grading_scheme_status" AS ENUM('active', 'retired');--> statement-breakpoint
CREATE TYPE "assessment"."mark_flag" AS ENUM('absent', 'exempt', 'incomplete');--> statement-breakpoint
CREATE TYPE "assessment"."result_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TABLE "assessment"."components" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"level_id" uuid,
	"name" text NOT NULL,
	"kind" "assessment"."component_kind" NOT NULL,
	"weight" smallint NOT NULL,
	"sequence" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_components_weight_check" CHECK ("weight" between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "assessment"."components" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."mark_corrections" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"mark_id" uuid NOT NULL,
	"from_score" numeric(6,2),
	"from_flag" "assessment"."mark_flag",
	"to_score" numeric(6,2),
	"to_flag" "assessment"."mark_flag",
	"reason" text NOT NULL,
	"corrected_by" uuid NOT NULL,
	"corrected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assessment"."mark_corrections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."marks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"assessment_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"score" numeric(6,2),
	"flag" "assessment"."mark_flag",
	"comment" text,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_marks_score_or_flag_check" CHECK (("score" is null) <> ("flag" is null) and ("score" is null or "score" >= 0))
);
--> statement-breakpoint
ALTER TABLE "assessment"."marks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."assessments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"academic_period_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"title" text NOT NULL,
	"max_score" numeric(6,2) NOT NULL,
	"held_on" date,
	"status" "assessment"."assessment_status" DEFAULT 'draft'::"assessment"."assessment_status" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"published_by" uuid,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_assessments_max_check" CHECK ("max_score" > 0 and "max_score" <= 1000)
);
--> statement-breakpoint
ALTER TABLE "assessment"."assessments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."settings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"default_scheme_id" uuid,
	"show_positions" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assessment"."settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."grade_bands" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"scheme_id" uuid NOT NULL,
	"sequence" smallint NOT NULL,
	"min_score" numeric(5,2) NOT NULL,
	"max_score" numeric(5,2) NOT NULL,
	"grade" text NOT NULL,
	"grade_point" numeric(4,2),
	"remark" text,
	"is_pass" boolean DEFAULT true NOT NULL,
	CONSTRAINT "assessment_grade_bands_range_check" CHECK ("min_score" >= 0 and "max_score" <= 100 and "max_score" >= "min_score")
);
--> statement-breakpoint
ALTER TABLE "assessment"."grade_bands" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."grading_schemes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"preset" "assessment"."grading_preset" DEFAULT 'custom'::"assessment"."grading_preset" NOT NULL,
	"status" "assessment"."grading_scheme_status" DEFAULT 'active'::"assessment"."grading_scheme_status" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"previous_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_grading_schemes_version_check" CHECK ("version" > 0)
);
--> statement-breakpoint
ALTER TABLE "assessment"."grading_schemes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."level_schemes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"level_id" uuid NOT NULL,
	"scheme_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assessment"."level_schemes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."report_remarks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"academic_period_id" uuid NOT NULL,
	"conduct" text,
	"interest" text,
	"class_teacher_remark" text,
	"head_teacher_remark" text,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assessment"."report_remarks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."result_publications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"academic_period_id" uuid NOT NULL,
	"status" "assessment"."result_status" DEFAULT 'draft'::"assessment"."result_status" NOT NULL,
	"scheme_id" uuid,
	"show_positions" boolean DEFAULT false NOT NULL,
	"published_by" uuid,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assessment"."result_publications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "assessment"."subject_results" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"publication_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"components" jsonb NOT NULL,
	"total" numeric(5,2),
	"complete" boolean NOT NULL,
	"grade" text,
	"grade_point" numeric(4,2),
	"remark" text,
	"is_pass" boolean,
	"position" integer
);
--> statement-breakpoint
ALTER TABLE "assessment"."subject_results" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "assessment_components_scope_idx" ON "assessment"."components" ("tenant_id","institution_id","level_id");--> statement-breakpoint
CREATE INDEX "assessment_mark_corrections_mark_idx" ON "assessment"."mark_corrections" ("tenant_id","mark_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_marks_unique" ON "assessment"."marks" ("tenant_id","assessment_id","learner_id");--> statement-breakpoint
CREATE INDEX "assessment_marks_learner_idx" ON "assessment"."marks" ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "assessment_assessments_class_idx" ON "assessment"."assessments" ("tenant_id","class_group_id","academic_period_id");--> statement-breakpoint
CREATE INDEX "assessment_assessments_course_idx" ON "assessment"."assessments" ("tenant_id","course_id","academic_period_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_settings_institution_unique" ON "assessment"."settings" ("tenant_id","institution_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_grade_bands_sequence_unique" ON "assessment"."grade_bands" ("tenant_id","scheme_id","sequence");--> statement-breakpoint
CREATE INDEX "assessment_grading_schemes_institution_idx" ON "assessment"."grading_schemes" ("tenant_id","institution_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_level_schemes_level_unique" ON "assessment"."level_schemes" ("tenant_id","level_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_report_remarks_unique" ON "assessment"."report_remarks" ("tenant_id","learner_id","academic_period_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_result_publications_unique" ON "assessment"."result_publications" ("tenant_id","class_group_id","academic_period_id");--> statement-breakpoint
CREATE INDEX "assessment_result_publications_scheme_idx" ON "assessment"."result_publications" ("tenant_id","scheme_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_subject_results_unique" ON "assessment"."subject_results" ("tenant_id","publication_id","learner_id","course_id");--> statement-breakpoint
CREATE INDEX "assessment_subject_results_learner_idx" ON "assessment"."subject_results" ("tenant_id","learner_id");--> statement-breakpoint
ALTER TABLE "assessment"."components" ADD CONSTRAINT "components_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."mark_corrections" ADD CONSTRAINT "mark_corrections_mark_id_marks_id_fkey" FOREIGN KEY ("mark_id") REFERENCES "assessment"."marks"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."marks" ADD CONSTRAINT "marks_assessment_id_assessments_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessment"."assessments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."marks" ADD CONSTRAINT "marks_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."assessments" ADD CONSTRAINT "assessments_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."assessments" ADD CONSTRAINT "assessments_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "academic"."courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."assessments" ADD CONSTRAINT "assessments_academic_period_id_academic_periods_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."assessments" ADD CONSTRAINT "assessments_component_id_components_id_fkey" FOREIGN KEY ("component_id") REFERENCES "assessment"."components"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."settings" ADD CONSTRAINT "settings_default_scheme_id_grading_schemes_id_fkey" FOREIGN KEY ("default_scheme_id") REFERENCES "assessment"."grading_schemes"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "assessment"."grade_bands" ADD CONSTRAINT "grade_bands_scheme_id_grading_schemes_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "assessment"."grading_schemes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."level_schemes" ADD CONSTRAINT "level_schemes_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."level_schemes" ADD CONSTRAINT "level_schemes_scheme_id_grading_schemes_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "assessment"."grading_schemes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."report_remarks" ADD CONSTRAINT "report_remarks_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."report_remarks" ADD CONSTRAINT "report_remarks_academic_period_id_academic_periods_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."result_publications" ADD CONSTRAINT "result_publications_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."result_publications" ADD CONSTRAINT "result_publications_academic_period_id_academic_periods_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."result_publications" ADD CONSTRAINT "result_publications_scheme_id_grading_schemes_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "assessment"."grading_schemes"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "assessment"."subject_results" ADD CONSTRAINT "subject_results_publication_id_result_publications_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "assessment"."result_publications"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."subject_results" ADD CONSTRAINT "subject_results_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment"."subject_results" ADD CONSTRAINT "subject_results_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "academic"."courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."components" AS PERMISSIVE FOR ALL TO public USING ("assessment"."components"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."components"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."mark_corrections" AS PERMISSIVE FOR ALL TO public USING ("assessment"."mark_corrections"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."mark_corrections"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."marks" AS PERMISSIVE FOR ALL TO public USING ("assessment"."marks"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."marks"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."assessments" AS PERMISSIVE FOR ALL TO public USING ("assessment"."assessments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."assessments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."settings" AS PERMISSIVE FOR ALL TO public USING ("assessment"."settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."grade_bands" AS PERMISSIVE FOR ALL TO public USING ("assessment"."grade_bands"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."grade_bands"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."grading_schemes" AS PERMISSIVE FOR ALL TO public USING ("assessment"."grading_schemes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."grading_schemes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."level_schemes" AS PERMISSIVE FOR ALL TO public USING ("assessment"."level_schemes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."level_schemes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."report_remarks" AS PERMISSIVE FOR ALL TO public USING ("assessment"."report_remarks"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."report_remarks"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."result_publications" AS PERMISSIVE FOR ALL TO public USING ("assessment"."result_publications"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."result_publications"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "assessment"."subject_results" AS PERMISSIVE FOR ALL TO public USING ("assessment"."subject_results"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("assessment"."subject_results"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "assessment"."grading_schemes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."grade_bands" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."level_schemes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."components" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."assessments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."marks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."mark_corrections" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."result_publications" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."subject_results" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment"."report_remarks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- The runtime role (no BYPASSRLS) needs access to the new schema. Skipped where the role has not
-- been created yet (fresh local databases); docs/03-data/drizzle-and-migrations.md.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA assessment TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA assessment TO athena_app;
  END IF;
END
$$;
