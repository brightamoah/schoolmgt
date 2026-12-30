CREATE TYPE "academic"."teaching_mode" AS ENUM('class_teacher', 'subject_teachers');--> statement-breakpoint
CREATE TABLE "academic"."teacher_subjects" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"teacher_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic"."teacher_subjects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."teachers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic"."teachers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."applied_changes" ADD COLUMN "target" text;--> statement-breakpoint
ALTER TABLE "academic"."education_levels" ADD COLUMN "teaching_mode" "academic"."teaching_mode";--> statement-breakpoint
CREATE UNIQUE INDEX "academic_teacher_subjects_unique" ON "academic"."teacher_subjects" ("tenant_id","teacher_id","course_id");--> statement-breakpoint
CREATE INDEX "academic_teacher_subjects_course_idx" ON "academic"."teacher_subjects" ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_teachers_unique" ON "academic"."teachers" ("tenant_id","institution_id","user_id");--> statement-breakpoint
ALTER TABLE "academic"."teacher_subjects" ADD CONSTRAINT "teacher_subjects_teacher_id_teachers_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "academic"."teachers"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "academic"."teacher_subjects" ADD CONSTRAINT "teacher_subjects_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "academic"."courses"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."teacher_subjects" AS PERMISSIVE FOR ALL TO public USING ("academic"."teacher_subjects"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."teacher_subjects"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."teachers" AS PERMISSIVE FOR ALL TO public USING ("academic"."teachers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."teachers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "academic"."teacher_subjects" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."teachers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "academic"."teachers", "academic"."teacher_subjects" TO athena_app;
  END IF;
END
$$;
