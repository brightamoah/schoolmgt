CREATE TYPE "academic"."change_kind" AS ENUM('attendance_register');--> statement-breakpoint
CREATE TABLE "academic"."applied_changes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"change_id" uuid NOT NULL,
	"kind" "academic"."change_kind" NOT NULL,
	"user_id" uuid NOT NULL,
	"made_at" timestamp with time zone NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic"."applied_changes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_applied_changes_unique" ON "academic"."applied_changes" ("tenant_id","change_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."applied_changes" AS PERMISSIVE FOR ALL TO public USING ("academic"."applied_changes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."applied_changes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "academic"."applied_changes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA "academic" TO athena_app;
    GRANT SELECT, INSERT ON "academic"."applied_changes" TO athena_app;
    REVOKE UPDATE, DELETE ON "academic"."applied_changes" FROM athena_app;
  END IF;
END
$$;
