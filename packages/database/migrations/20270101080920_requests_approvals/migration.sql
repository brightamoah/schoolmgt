CREATE SCHEMA "workflow";
--> statement-breakpoint
CREATE TYPE "workflow"."approver_kind" AS ENUM('manager', 'position', 'role', 'person');--> statement-breakpoint
CREATE TYPE "workflow"."request_status" AS ENUM('pending', 'approved', 'declined', 'withdrawn');--> statement-breakpoint
CREATE TYPE "workflow"."request_step_status" AS ENUM('waiting', 'open', 'approved', 'declined');--> statement-breakpoint
ALTER TYPE "identity"."permission" ADD VALUE 'requests.manage' BEFORE 'audit.view';--> statement-breakpoint
ALTER TYPE "tenant"."module" ADD VALUE 'requests';--> statement-breakpoint
CREATE TABLE "workflow"."request_steps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"approver" "workflow"."approver_kind" NOT NULL,
	"label" text,
	"system_role" "identity"."membership_role",
	"approver_user_ids" uuid[] NOT NULL,
	"status" "workflow"."request_step_status" DEFAULT 'waiting'::"workflow"."request_step_status" NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"comment" text,
	CONSTRAINT "workflow_request_steps_decided_check" CHECK (("status" in ('approved', 'declined')) = ("decided_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "workflow"."request_steps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workflow"."request_type_steps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"approver" "workflow"."approver_kind" NOT NULL,
	"position_id" uuid,
	"role_id" uuid,
	"system_role" "identity"."membership_role",
	"user_id" uuid,
	"min_amount_minor" bigint,
	CONSTRAINT "workflow_request_type_steps_amount_check" CHECK ("min_amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "workflow"."request_type_steps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workflow"."request_types" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"asks_amount" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workflow"."request_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workflow"."requests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"type_name" text NOT NULL,
	"requester_user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"details" text,
	"amount_minor" bigint,
	"status" "workflow"."request_status" DEFAULT 'pending'::"workflow"."request_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workflow"."requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workflow"."stand_ins" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"stand_in_user_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	CONSTRAINT "workflow_stand_ins_dates_check" CHECK ("ends_on" >= "starts_on"),
	CONSTRAINT "workflow_stand_ins_self_check" CHECK ("stand_in_user_id" <> "user_id")
);
--> statement-breakpoint
ALTER TABLE "workflow"."stand_ins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_request_steps_unique" ON "workflow"."request_steps" ("tenant_id","request_id","sequence");--> statement-breakpoint
CREATE INDEX "workflow_request_steps_open_idx" ON "workflow"."request_steps" USING gin ("approver_user_ids") WHERE status = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_request_type_steps_unique" ON "workflow"."request_type_steps" ("tenant_id","type_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_request_types_tenant_id_unique" ON "workflow"."request_types" ("tenant_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_request_types_name_unique" ON "workflow"."request_types" ("tenant_id","institution_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_requests_tenant_id_unique" ON "workflow"."requests" ("tenant_id","id");--> statement-breakpoint
CREATE INDEX "workflow_requests_school_idx" ON "workflow"."requests" ("tenant_id","institution_id","created_at");--> statement-breakpoint
CREATE INDEX "workflow_requests_requester_idx" ON "workflow"."requests" ("tenant_id","requester_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_stand_ins_user_unique" ON "workflow"."stand_ins" ("tenant_id","user_id");--> statement-breakpoint
CREATE INDEX "workflow_stand_ins_stand_in_idx" ON "workflow"."stand_ins" ("tenant_id","stand_in_user_id");--> statement-breakpoint
ALTER TABLE "workflow"."request_steps" ADD CONSTRAINT "request_steps_decided_by_user_id_users_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "identity"."users"("id");--> statement-breakpoint
ALTER TABLE "workflow"."request_steps" ADD CONSTRAINT "request_steps_request_fkey" FOREIGN KEY ("tenant_id","request_id") REFERENCES "workflow"."requests"("tenant_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflow"."request_type_steps" ADD CONSTRAINT "request_type_steps_role_id_roles_id_fkey" FOREIGN KEY ("role_id") REFERENCES "identity"."roles"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflow"."request_type_steps" ADD CONSTRAINT "request_type_steps_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflow"."request_type_steps" ADD CONSTRAINT "request_type_steps_type_fkey" FOREIGN KEY ("tenant_id","type_id") REFERENCES "workflow"."request_types"("tenant_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflow"."requests" ADD CONSTRAINT "requests_requester_user_id_users_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "identity"."users"("id");--> statement-breakpoint
ALTER TABLE "workflow"."requests" ADD CONSTRAINT "requests_type_fkey" FOREIGN KEY ("tenant_id","type_id") REFERENCES "workflow"."request_types"("tenant_id","id");--> statement-breakpoint
ALTER TABLE "workflow"."stand_ins" ADD CONSTRAINT "stand_ins_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflow"."stand_ins" ADD CONSTRAINT "stand_ins_stand_in_user_id_users_id_fkey" FOREIGN KEY ("stand_in_user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "workflow"."request_steps" AS PERMISSIVE FOR ALL TO public USING ("workflow"."request_steps"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("workflow"."request_steps"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "workflow"."request_steps" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."request_steps"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."request_steps"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "workflow"."request_type_steps" AS PERMISSIVE FOR ALL TO public USING ("workflow"."request_type_steps"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("workflow"."request_type_steps"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "workflow"."request_type_steps" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."request_type_steps"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."request_type_steps"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "workflow"."request_types" AS PERMISSIVE FOR ALL TO public USING ("workflow"."request_types"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("workflow"."request_types"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "workflow"."request_types" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."request_types"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."request_types"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "workflow"."requests" AS PERMISSIVE FOR ALL TO public USING ("workflow"."requests"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("workflow"."requests"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "workflow"."requests" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."requests"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "workflow"."requests"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "workflow"."stand_ins" AS PERMISSIVE FOR ALL TO public USING ("workflow"."stand_ins"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("workflow"."stand_ins"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "workflow"."request_types" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow"."request_type_steps" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow"."requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow"."request_steps" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow"."stand_ins" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA "workflow" TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "workflow"."request_types", "workflow"."request_type_steps", "workflow"."stand_ins"
    TO athena_app;
    -- A request and its decisions are never deleted.
    GRANT SELECT, INSERT, UPDATE ON "workflow"."requests", "workflow"."request_steps" TO athena_app;
    REVOKE DELETE ON "workflow"."requests", "workflow"."request_steps" FROM athena_app;
  END IF;
END
$$;
