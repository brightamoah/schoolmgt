CREATE SCHEMA "communication";
--> statement-breakpoint
CREATE TYPE "attendance"."absence_request_status" AS ENUM('pending', 'approved', 'declined', 'withdrawn');--> statement-breakpoint
CREATE TYPE "communication"."announcement_audience" AS ENUM('everyone', 'families', 'staff');--> statement-breakpoint
CREATE TYPE "tenant"."two_factor_policy" AS ENUM('optional', 'managers', 'staff');--> statement-breakpoint
ALTER TYPE "identity"."permission" ADD VALUE 'announcements.manage' BEFORE 'finance.view';--> statement-breakpoint
CREATE TABLE "attendance"."absence_requests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" "attendance"."absence_reason" NOT NULL,
	"note" text,
	"status" "attendance"."absence_request_status" DEFAULT 'pending'::"attendance"."absence_request_status" NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_absence_requests_dates_check" CHECK ("ends_on" >= "starts_on")
);
--> statement-breakpoint
ALTER TABLE "attendance"."absence_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."reminders" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"balance_minor" bigint NOT NULL,
	"sent_by_user_id" uuid NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing"."reminders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "communication"."announcements" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"audience" "communication"."announcement_audience" NOT NULL,
	"level_id" uuid,
	"class_group_id" uuid,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"expires_on" date,
	"emailed_at" timestamp with time zone,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "communication_announcements_target_check" CHECK ("level_id" is null or "class_group_id" is null)
);
--> statement-breakpoint
ALTER TABLE "communication"."announcements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."sign_in_attempts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"email_hash" text NOT NULL UNIQUE,
	"failures" integer DEFAULT 0 NOT NULL,
	"last_failed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "attendance"."settings" ADD COLUMN "notify_absences" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ADD COLUMN "two_factor_policy" "tenant"."two_factor_policy" DEFAULT 'optional'::"tenant"."two_factor_policy" NOT NULL;--> statement-breakpoint
CREATE INDEX "attendance_absence_requests_list_idx" ON "attendance"."absence_requests" ("tenant_id","institution_id","status","starts_on");--> statement-breakpoint
CREATE INDEX "attendance_absence_requests_learner_idx" ON "attendance"."absence_requests" ("learner_id","starts_on");--> statement-breakpoint
CREATE INDEX "billing_reminders_learner_idx" ON "billing"."reminders" ("tenant_id","learner_id","sent_at");--> statement-breakpoint
CREATE INDEX "communication_announcements_list_idx" ON "communication"."announcements" ("tenant_id","institution_id","created_at");--> statement-breakpoint
CREATE INDEX "identity_sign_in_attempts_failed_idx" ON "identity"."sign_in_attempts" ("last_failed_at");--> statement-breakpoint
ALTER TABLE "attendance"."absence_requests" ADD CONSTRAINT "absence_requests_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing"."reminders" ADD CONSTRAINT "reminders_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "communication"."announcements" ADD CONSTRAINT "announcements_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "communication"."announcements" ADD CONSTRAINT "announcements_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance"."absence_requests" AS PERMISSIVE FOR ALL TO public USING ("attendance"."absence_requests"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("attendance"."absence_requests"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."reminders" AS PERMISSIVE FOR ALL TO public USING ("billing"."reminders"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."reminders"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "communication"."announcements" AS PERMISSIVE FOR ALL TO public USING ("communication"."announcements"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("communication"."announcements"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "attendance"."absence_requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "billing"."reminders" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "communication"."announcements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA "communication" TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "attendance"."absence_requests", "billing"."reminders", "communication"."announcements",
      "identity"."sign_in_attempts"
    TO athena_app;
  END IF;
END
$$;
