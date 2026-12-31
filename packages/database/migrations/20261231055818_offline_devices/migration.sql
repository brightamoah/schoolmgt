CREATE TYPE "identity"."queued_kind" AS ENUM('register', 'marks', 'assessment', 'admission', 'learner', 'payment', 'guardian', 'request');--> statement-breakpoint
CREATE TYPE "identity"."refused_outcome" AS ENUM('sent', 'discarded');--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'learner_class';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'learner_status';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'guardian';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'learner_photo';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'announcement';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'invoice';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'results';--> statement-breakpoint
CREATE TABLE "identity"."devices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"session_id" uuid,
	"user_agent" text,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"health_approved_at" timestamp with time zone,
	"health_approved_by" uuid,
	"cleared_at" timestamp with time zone,
	"cleared_by" uuid,
	"wiped_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."devices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."refused_changes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid,
	"user_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"change_id" uuid NOT NULL,
	"kind" "identity"."queued_kind" NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"reason" text NOT NULL,
	"made_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone,
	"outcome" "identity"."refused_outcome",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."refused_changes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "identity_devices_unique" ON "identity"."devices" ("tenant_id","user_id","device_id");--> statement-breakpoint
CREATE INDEX "identity_devices_seen_idx" ON "identity"."devices" ("tenant_id","last_seen_at");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_refused_changes_unique" ON "identity"."refused_changes" ("tenant_id","change_id");--> statement-breakpoint
CREATE INDEX "identity_refused_changes_open_idx" ON "identity"."refused_changes" ("tenant_id","created_at");--> statement-breakpoint
ALTER TABLE "identity"."devices" ADD CONSTRAINT "devices_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."devices" ADD CONSTRAINT "devices_session_id_sessions_id_fkey" FOREIGN KEY ("session_id") REFERENCES "identity"."sessions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "identity"."refused_changes" ADD CONSTRAINT "refused_changes_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."devices" AS PERMISSIVE FOR ALL TO public USING ("identity"."devices"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."devices"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."refused_changes" AS PERMISSIVE FOR ALL TO public USING ("identity"."refused_changes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."refused_changes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "identity"."refused_changes" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "identity"."refused_changes"."institution_id" is null or "identity"."refused_changes"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "identity"."refused_changes"."institution_id" is null or "identity"."refused_changes"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
ALTER TABLE "identity"."devices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."refused_changes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE ON "identity"."devices", "identity"."refused_changes" TO athena_app;
    REVOKE DELETE ON "identity"."devices", "identity"."refused_changes" FROM athena_app;
  END IF;
END
$$;
