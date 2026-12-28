CREATE SCHEMA "platform";
--> statement-breakpoint
CREATE TYPE "platform"."console_action" AS ENUM('signed_in', 'sign_in_refused', 'code_refused', 'password_set', 'member_invited', 'member_role_changed', 'member_removed', 'school_created', 'school_invited', 'school_suspended', 'school_reopened', 'request_approved', 'request_declined');--> statement-breakpoint
CREATE TYPE "platform"."operator_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TYPE "platform"."operator_token_purpose" AS ENUM('password', 'sign_in_challenge');--> statement-breakpoint
CREATE TYPE "platform"."school_request_status" AS ENUM('unconfirmed', 'pending', 'approved', 'declined');--> statement-breakpoint
CREATE TABLE "platform"."events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"action" "platform"."console_action" NOT NULL,
	"operator_id" uuid,
	"operator_name" text,
	"subject" text,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform"."events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform"."operator_recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"operator_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform"."operator_recovery_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform"."operator_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"operator_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform"."operator_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform"."operator_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"operator_id" uuid NOT NULL,
	"purpose" "platform"."operator_token_purpose" NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform"."operator_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform"."operators" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"email" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"role" "platform"."operator_role" DEFAULT 'member'::"platform"."operator_role" NOT NULL,
	"password_hash" text,
	"totp_secret_ciphertext" text,
	"totp_confirmed_at" timestamp with time zone,
	"totp_last_step" bigint DEFAULT 0 NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform"."operators" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform"."school_requests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"status" "platform"."school_request_status" DEFAULT 'unconfirmed'::"platform"."school_request_status" NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"country_code" text NOT NULL,
	"timezone" text NOT NULL,
	"default_locale" "tenant"."locale" DEFAULT 'en'::"tenant"."locale" NOT NULL,
	"admin_name" text NOT NULL,
	"admin_email" text NOT NULL,
	"phone" text,
	"note" text,
	"token_hash" text NOT NULL UNIQUE,
	"confirmed_at" timestamp with time zone,
	"decided_by_operator_id" uuid,
	"decided_by_name" text,
	"decided_at" timestamp with time zone,
	"decline_reason" text,
	"school_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform"."school_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "platform_events_time_idx" ON "platform"."events" ("created_at");--> statement-breakpoint
CREATE INDEX "platform_operator_recovery_codes_operator_idx" ON "platform"."operator_recovery_codes" ("operator_id");--> statement-breakpoint
CREATE INDEX "platform_operator_sessions_operator_idx" ON "platform"."operator_sessions" ("operator_id");--> statement-breakpoint
CREATE INDEX "platform_operator_tokens_operator_idx" ON "platform"."operator_tokens" ("operator_id","purpose","created_at");--> statement-breakpoint
CREATE INDEX "platform_school_requests_status_idx" ON "platform"."school_requests" ("status","created_at");--> statement-breakpoint
CREATE INDEX "platform_school_requests_email_idx" ON "platform"."school_requests" ("admin_email","created_at");--> statement-breakpoint
ALTER TABLE "platform"."operator_recovery_codes" ADD CONSTRAINT "operator_recovery_codes_operator_id_operators_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "platform"."operators"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "platform"."operator_sessions" ADD CONSTRAINT "operator_sessions_operator_id_operators_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "platform"."operators"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "platform"."operator_tokens" ADD CONSTRAINT "operator_tokens_operator_id_operators_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "platform"."operators"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "platform"."school_requests" ADD CONSTRAINT "school_requests_decided_by_operator_id_operators_id_fkey" FOREIGN KEY ("decided_by_operator_id") REFERENCES "platform"."operators"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE POLICY "console_only" ON "platform"."events" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.console', true) = 'on') WITH CHECK (current_setting('app.console', true) = 'on');--> statement-breakpoint
CREATE POLICY "console_only" ON "platform"."operator_recovery_codes" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.console', true) = 'on') WITH CHECK (current_setting('app.console', true) = 'on');--> statement-breakpoint
CREATE POLICY "console_only" ON "platform"."operator_sessions" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.console', true) = 'on') WITH CHECK (current_setting('app.console', true) = 'on');--> statement-breakpoint
CREATE POLICY "console_only" ON "platform"."operator_tokens" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.console', true) = 'on') WITH CHECK (current_setting('app.console', true) = 'on');--> statement-breakpoint
CREATE POLICY "console_only" ON "platform"."operators" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.console', true) = 'on') WITH CHECK (current_setting('app.console', true) = 'on');--> statement-breakpoint
CREATE POLICY "console_only" ON "platform"."school_requests" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.console', true) = 'on') WITH CHECK (current_setting('app.console', true) = 'on');
--> statement-breakpoint
-- Whoever already runs the system keeps access: the console emails them a link to choose a new password.
INSERT INTO "platform"."operators" ("email", "name", "role")
SELECT lower(u."email"), u."name", 'owner' FROM "identity"."platform_admins" a JOIN "identity"."users" u ON u."id" = a."user_id"
ON CONFLICT ("email") DO NOTHING;
--> statement-breakpoint
ALTER TABLE "platform"."events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "platform"."operator_recovery_codes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "platform"."operator_sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "platform"."operator_tokens" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "platform"."operators" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "platform"."school_requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA "platform" TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "platform"."operators", "platform"."operator_recovery_codes", "platform"."operator_sessions",
      "platform"."operator_tokens", "platform"."school_requests"
    TO athena_app;
    -- The console's log can be read and added to, never changed.
    GRANT SELECT, INSERT ON "platform"."events" TO athena_app;
  END IF;
END
$$;
