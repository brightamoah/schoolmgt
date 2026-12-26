CREATE TYPE "identity"."permission" AS ENUM('settings.manage', 'people.view', 'people.manage', 'roles.manage', 'academics.view', 'academics.manage', 'learners.view', 'learners.manage', 'attendance.take', 'attendance.view', 'attendance.manage', 'assessment.enter', 'assessment.view', 'assessment.manage', 'admissions.view', 'admissions.manage', 'finance.view', 'finance.collect', 'finance.manage');--> statement-breakpoint
ALTER TYPE "identity"."membership_role" ADD VALUE 'staff';--> statement-breakpoint
CREATE TABLE "identity"."role_assignments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"assigned_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."role_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."roles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"system_role" "identity"."membership_role",
	"name" text,
	"description" text,
	"permissions" "identity"."permission"[] NOT NULL,
	"updated_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "identity_roles_kind_check" CHECK (("system_role" is null) <> ("name" is null))
);
--> statement-breakpoint
ALTER TABLE "identity"."roles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "identity_role_assignments_unique" ON "identity"."role_assignments" ("tenant_id","user_id","role_id");--> statement-breakpoint
CREATE INDEX "identity_role_assignments_role_idx" ON "identity"."role_assignments" ("tenant_id","role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_roles_tenant_id_unique" ON "identity"."roles" ("tenant_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_roles_name_unique" ON "identity"."roles" ("tenant_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "identity_roles_system_role_unique" ON "identity"."roles" ("tenant_id","system_role");--> statement-breakpoint
ALTER TABLE "identity"."role_assignments" ADD CONSTRAINT "role_assignments_assigned_by_user_id_users_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "identity"."users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "identity"."role_assignments" ADD CONSTRAINT "role_assignments_membership_fkey" FOREIGN KEY ("tenant_id","user_id") REFERENCES "identity"."memberships"("tenant_id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."role_assignments" ADD CONSTRAINT "role_assignments_role_fkey" FOREIGN KEY ("tenant_id","role_id") REFERENCES "identity"."roles"("tenant_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."roles" ADD CONSTRAINT "roles_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."role_assignments" AS PERMISSIVE FOR ALL TO public USING ("identity"."role_assignments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."role_assignments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."roles" AS PERMISSIVE FOR ALL TO public USING ("identity"."roles"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."roles"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "identity"."roles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."role_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "identity"."roles", "identity"."role_assignments" TO athena_app;
  END IF;
END
$$;
