CREATE SCHEMA "attendance";
--> statement-breakpoint
CREATE TYPE "attendance"."absence_reason" AS ENUM('illness', 'medical_appointment', 'family', 'bereavement', 'religious', 'transport', 'weather', 'school_activity', 'unknown', 'other');--> statement-breakpoint
CREATE TYPE "attendance"."attendance_status" AS ENUM('present', 'late', 'absent', 'excused', 'sick', 'suspended', 'remote', 'not_expected');--> statement-breakpoint
CREATE TYPE "attendance"."register_session" AS ENUM('daily', 'morning', 'afternoon');--> statement-breakpoint
CREATE TYPE "attendance"."register_status" AS ENUM('draft', 'submitted');--> statement-breakpoint
CREATE TYPE "attendance"."registers_per_day" AS ENUM('once', 'twice');--> statement-breakpoint
CREATE TABLE "attendance"."corrections" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"from_status" "attendance"."attendance_status" NOT NULL,
	"to_status" "attendance"."attendance_status" NOT NULL,
	"reason" text NOT NULL,
	"corrected_by" uuid NOT NULL,
	"corrected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance"."corrections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance"."records" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"register_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"status" "attendance"."attendance_status" NOT NULL,
	"reason" "attendance"."absence_reason",
	"minutes_late" integer,
	"note" text,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_records_minutes_check" CHECK ("minutes_late" is null or "minutes_late" between 0 and 600)
);
--> statement-breakpoint
ALTER TABLE "attendance"."records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance"."registers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"academic_period_id" uuid,
	"date" date NOT NULL,
	"session" "attendance"."register_session" DEFAULT 'daily'::"attendance"."register_session" NOT NULL,
	"status" "attendance"."register_status" DEFAULT 'draft'::"attendance"."register_status" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"taken_by" uuid NOT NULL,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance"."registers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance"."settings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"registers_per_day" "attendance"."registers_per_day" DEFAULT 'once'::"attendance"."registers_per_day" NOT NULL,
	"edit_window_days" integer DEFAULT 3 NOT NULL,
	"weekend_registers" boolean DEFAULT false NOT NULL,
	"low_attendance_percent" integer DEFAULT 90 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_settings_window_check" CHECK ("edit_window_days" between 0 and 60),
	CONSTRAINT "attendance_settings_low_check" CHECK ("low_attendance_percent" between 0 and 100)
);
--> statement-breakpoint
ALTER TABLE "attendance"."settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "attendance_corrections_record_idx" ON "attendance"."corrections" ("tenant_id","record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_records_unique" ON "attendance"."records" ("tenant_id","register_id","learner_id");--> statement-breakpoint
CREATE INDEX "attendance_records_learner_idx" ON "attendance"."records" ("tenant_id","learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_registers_unique" ON "attendance"."registers" ("tenant_id","class_group_id","date","session");--> statement-breakpoint
CREATE INDEX "attendance_registers_day_idx" ON "attendance"."registers" ("tenant_id","institution_id","date");--> statement-breakpoint
CREATE INDEX "attendance_registers_class_idx" ON "attendance"."registers" ("tenant_id","class_group_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_settings_institution_unique" ON "attendance"."settings" ("tenant_id","institution_id");--> statement-breakpoint
ALTER TABLE "attendance"."corrections" ADD CONSTRAINT "corrections_record_id_records_id_fkey" FOREIGN KEY ("record_id") REFERENCES "attendance"."records"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "attendance"."records" ADD CONSTRAINT "records_register_id_registers_id_fkey" FOREIGN KEY ("register_id") REFERENCES "attendance"."registers"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "attendance"."records" ADD CONSTRAINT "records_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "attendance"."registers" ADD CONSTRAINT "registers_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "attendance"."registers" ADD CONSTRAINT "registers_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "attendance"."registers" ADD CONSTRAINT "registers_academic_period_id_academic_periods_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance"."corrections" AS PERMISSIVE FOR ALL TO public USING ("attendance"."corrections"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("attendance"."corrections"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance"."records" AS PERMISSIVE FOR ALL TO public USING ("attendance"."records"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("attendance"."records"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance"."registers" AS PERMISSIVE FOR ALL TO public USING ("attendance"."registers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("attendance"."registers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance"."settings" AS PERMISSIVE FOR ALL TO public USING ("attendance"."settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("attendance"."settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "attendance"."settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "attendance"."registers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "attendance"."records" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "attendance"."corrections" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- The runtime role (no BYPASSRLS) needs access to the new schema. Skipped where the role has not
-- been created yet (fresh local databases); docs/03-data/drizzle-and-migrations.md.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA attendance TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA attendance TO athena_app;
  END IF;
END
$$;
