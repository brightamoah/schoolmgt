CREATE TABLE "academic"."subject_teachers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic"."subject_teachers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_subject_teachers_unique" ON "academic"."subject_teachers" ("tenant_id","class_group_id","course_id","user_id");--> statement-breakpoint
CREATE INDEX "academic_subject_teachers_user_idx" ON "academic"."subject_teachers" ("tenant_id","user_id");--> statement-breakpoint
ALTER TABLE "academic"."subject_teachers" ADD CONSTRAINT "subject_teachers_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "academic"."subject_teachers" ADD CONSTRAINT "subject_teachers_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "academic"."courses"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."subject_teachers" AS PERMISSIVE FOR ALL TO public USING ("academic"."subject_teachers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."subject_teachers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "academic"."subject_teachers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "academic"."subject_teachers" TO athena_app;
  END IF;
END
$$;
