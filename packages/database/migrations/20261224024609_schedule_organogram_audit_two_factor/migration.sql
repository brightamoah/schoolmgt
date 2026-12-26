CREATE SCHEMA "audit";
--> statement-breakpoint
CREATE SCHEMA "scheduling";
--> statement-breakpoint
CREATE TYPE "audit"."area" AS ENUM('account', 'settings', 'people', 'academics', 'schedule', 'learners', 'attendance', 'assessment', 'admissions', 'finance');--> statement-breakpoint
CREATE TYPE "scheduling"."activity_audience" AS ENUM('everyone', 'staff');--> statement-breakpoint
CREATE TYPE "scheduling"."activity_category" AS ENUM('holiday', 'exam', 'meeting', 'sports', 'trip', 'club', 'deadline', 'other');--> statement-breakpoint
CREATE TYPE "scheduling"."slot_kind" AS ENUM('lesson', 'break', 'assembly');--> statement-breakpoint
ALTER TYPE "identity"."auth_token_purpose" ADD VALUE 'sign_in_challenge';--> statement-breakpoint
ALTER TYPE "identity"."permission" ADD VALUE 'organisation.view' BEFORE 'roles.manage';--> statement-breakpoint
ALTER TYPE "identity"."permission" ADD VALUE 'organisation.manage' BEFORE 'roles.manage';--> statement-breakpoint
ALTER TYPE "identity"."permission" ADD VALUE 'schedule.manage' BEFORE 'learners.view';--> statement-breakpoint
ALTER TYPE "identity"."permission" ADD VALUE 'audit.view';--> statement-breakpoint
CREATE TABLE "audit"."events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"actor_name" text,
	"area" "audit"."area" NOT NULL,
	"action" text NOT NULL,
	"subject_id" uuid,
	"subject_label" text,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit"."events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."position_holders" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"position_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."position_holders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."positions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid,
	"title" text NOT NULL,
	"department" text,
	"parent_id" uuid,
	"sequence" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "identity_positions_parent_check" CHECK ("parent_id" <> "id")
);
--> statement-breakpoint
ALTER TABLE "identity"."positions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."recovery_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."two_factor" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL UNIQUE,
	"secret_ciphertext" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"last_used_step" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."two_factor" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduling"."activities" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"category" "scheduling"."activity_category" DEFAULT 'other'::"scheduling"."activity_category" NOT NULL,
	"audience" "scheduling"."activity_audience" DEFAULT 'everyone'::"scheduling"."activity_audience" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"starts_at" time,
	"ends_at" time,
	"location" text,
	"class_group_id" uuid,
	"repeat_until" date,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheduling_activities_dates_check" CHECK ("ends_on" >= "starts_on"),
	CONSTRAINT "scheduling_activities_times_check" CHECK (("starts_at" is null) = ("ends_at" is null)),
	CONSTRAINT "scheduling_activities_repeat_check" CHECK ("repeat_until" is null or "repeat_until" > "ends_on")
);
--> statement-breakpoint
ALTER TABLE "scheduling"."activities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduling"."schedule_settings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scheduling"."schedule_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduling"."time_slots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "scheduling"."slot_kind" DEFAULT 'lesson'::"scheduling"."slot_kind" NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheduling_time_slots_order_check" CHECK ("ends_at" > "starts_at")
);
--> statement-breakpoint
ALTER TABLE "scheduling"."time_slots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduling"."timetable_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"academic_period_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"course_id" uuid NOT NULL,
	"teacher_user_id" uuid,
	"room" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheduling_entries_weekday_check" CHECK ("weekday" between 1 and 7)
);
--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduling"."timetable_publications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"academic_period_id" uuid NOT NULL,
	"published_by_user_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_publications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."auth_tokens" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "audit_events_tenant_time_idx" ON "audit"."events" ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_tenant_actor_idx" ON "audit"."events" ("tenant_id","actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_tenant_subject_idx" ON "audit"."events" ("tenant_id","subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_position_holders_unique" ON "identity"."position_holders" ("tenant_id","position_id","user_id");--> statement-breakpoint
CREATE INDEX "identity_position_holders_user_idx" ON "identity"."position_holders" ("tenant_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_positions_tenant_id_unique" ON "identity"."positions" ("tenant_id","id");--> statement-breakpoint
CREATE INDEX "identity_positions_parent_idx" ON "identity"."positions" ("tenant_id","parent_id","sequence");--> statement-breakpoint
CREATE INDEX "identity_recovery_codes_user_idx" ON "identity"."recovery_codes" ("user_id");--> statement-breakpoint
CREATE INDEX "scheduling_activities_dates_idx" ON "scheduling"."activities" ("tenant_id","institution_id","starts_on");--> statement-breakpoint
CREATE UNIQUE INDEX "scheduling_settings_institution_unique" ON "scheduling"."schedule_settings" ("tenant_id","institution_id");--> statement-breakpoint
CREATE INDEX "scheduling_time_slots_institution_idx" ON "scheduling"."time_slots" ("tenant_id","institution_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "scheduling_entries_class_unique" ON "scheduling"."timetable_entries" ("tenant_id","academic_period_id","class_group_id","weekday","slot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scheduling_entries_teacher_unique" ON "scheduling"."timetable_entries" ("tenant_id","academic_period_id","teacher_user_id","weekday","slot_id") WHERE "teacher_user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "scheduling_entries_room_unique" ON "scheduling"."timetable_entries" ("tenant_id","academic_period_id",lower("room"),"weekday","slot_id") WHERE "room" is not null;--> statement-breakpoint
CREATE INDEX "scheduling_entries_teacher_idx" ON "scheduling"."timetable_entries" ("tenant_id","teacher_user_id","weekday");--> statement-breakpoint
CREATE INDEX "scheduling_entries_slot_idx" ON "scheduling"."timetable_entries" ("slot_id");--> statement-breakpoint
CREATE INDEX "scheduling_entries_course_idx" ON "scheduling"."timetable_entries" ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scheduling_publications_period_unique" ON "scheduling"."timetable_publications" ("tenant_id","academic_period_id");--> statement-breakpoint
ALTER TABLE "identity"."position_holders" ADD CONSTRAINT "position_holders_position_fkey" FOREIGN KEY ("tenant_id","position_id") REFERENCES "identity"."positions"("tenant_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."position_holders" ADD CONSTRAINT "position_holders_membership_fkey" FOREIGN KEY ("tenant_id","user_id") REFERENCES "identity"."memberships"("tenant_id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."positions" ADD CONSTRAINT "positions_parent_fkey" FOREIGN KEY ("tenant_id","parent_id") REFERENCES "identity"."positions"("tenant_id","id");--> statement-breakpoint
ALTER TABLE "identity"."recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."two_factor" ADD CONSTRAINT "two_factor_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "scheduling"."activities" ADD CONSTRAINT "activities_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_entries" ADD CONSTRAINT "timetable_entries_academic_period_id_academic_periods_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_entries" ADD CONSTRAINT "timetable_entries_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_entries" ADD CONSTRAINT "timetable_entries_slot_id_time_slots_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "scheduling"."time_slots"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_entries" ADD CONSTRAINT "timetable_entries_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "academic"."courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_publications" ADD CONSTRAINT "timetable_publications_ZoAmRlOED5fC_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "audit"."events" AS PERMISSIVE FOR ALL TO public USING ("audit"."events"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("audit"."events"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."position_holders" AS PERMISSIVE FOR ALL TO public USING ("identity"."position_holders"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."position_holders"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."positions" AS PERMISSIVE FOR ALL TO public USING ("identity"."positions"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."positions"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "user_isolation" ON "identity"."recovery_codes" AS PERMISSIVE FOR ALL TO public USING ("identity"."recovery_codes"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("identity"."recovery_codes"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "user_isolation" ON "identity"."two_factor" AS PERMISSIVE FOR ALL TO public USING ("identity"."two_factor"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("identity"."two_factor"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "scheduling"."activities" AS PERMISSIVE FOR ALL TO public USING ("scheduling"."activities"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("scheduling"."activities"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "scheduling"."schedule_settings" AS PERMISSIVE FOR ALL TO public USING ("scheduling"."schedule_settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("scheduling"."schedule_settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "scheduling"."time_slots" AS PERMISSIVE FOR ALL TO public USING ("scheduling"."time_slots"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("scheduling"."time_slots"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "scheduling"."timetable_entries" AS PERMISSIVE FOR ALL TO public USING ("scheduling"."timetable_entries"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("scheduling"."timetable_entries"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "scheduling"."timetable_publications" AS PERMISSIVE FOR ALL TO public USING ("scheduling"."timetable_publications"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("scheduling"."timetable_publications"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "audit"."events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."positions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."position_holders" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."two_factor" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."recovery_codes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "scheduling"."schedule_settings" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "scheduling"."time_slots" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_entries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "scheduling"."timetable_publications" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "scheduling"."activities" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE FUNCTION "audit"."refuse_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit events cannot be changed or deleted.' USING ERRCODE = 'insufficient_privilege';
END
$$;
--> statement-breakpoint
CREATE TRIGGER "audit_events_append_only" BEFORE UPDATE OR DELETE ON "audit"."events" FOR EACH ROW EXECUTE FUNCTION "audit"."refuse_change"();
--> statement-breakpoint
CREATE TRIGGER "audit_events_no_truncate" BEFORE TRUNCATE ON "audit"."events" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."refuse_change"();
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA "audit", "scheduling" TO athena_app;
    REVOKE ALL ON "audit"."events" FROM athena_app;
    GRANT SELECT, INSERT ON "audit"."events" TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "identity"."positions", "identity"."position_holders", "identity"."two_factor", "identity"."recovery_codes",
      "scheduling"."schedule_settings", "scheduling"."time_slots", "scheduling"."timetable_entries",
      "scheduling"."timetable_publications", "scheduling"."activities"
    TO athena_app;
  END IF;
END
$$;
