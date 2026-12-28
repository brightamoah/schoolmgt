CREATE TYPE "notification"."mail_message_status" AS ENUM('queued', 'sending', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "notification"."mail_template" AS ENUM('verify_email', 'complete_signup', 'account_exists', 'reset_password', 'password_changed', 'invitation', 'application_received', 'application_update', 'notice', 'mail_test');--> statement-breakpoint
CREATE TABLE "notification"."mail_messages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"template" "notification"."mail_template" NOT NULL,
	"recipient" text NOT NULL,
	"subject" text NOT NULL,
	"batch_id" uuid,
	"dedupe_key" text,
	"status" "notification"."mail_message_status" DEFAULT 'queued'::"notification"."mail_message_status" NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"data_ciphertext" text,
	"last_error" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification"."mail_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_mail_messages_dedupe_unique" ON "notification"."mail_messages" ("tenant_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notification_mail_messages_list_idx" ON "notification"."mail_messages" ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "notification_mail_messages_batch_idx" ON "notification"."mail_messages" ("tenant_id","batch_id");--> statement-breakpoint
CREATE INDEX "notification_mail_messages_created_idx" ON "notification"."mail_messages" ("created_at");--> statement-breakpoint
CREATE INDEX "notification_mail_messages_waiting_idx" ON "notification"."mail_messages" ("next_attempt_at") WHERE status in ('queued', 'sending');--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "notification"."mail_messages" AS PERMISSIVE FOR ALL TO public USING ("notification"."mail_messages"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("notification"."mail_messages"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "mail_worker" ON "notification"."mail_messages" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.mail_worker', true) = 'on') WITH CHECK (current_setting('app.mail_worker', true) = 'on');
--> statement-breakpoint
ALTER TABLE "notification"."mail_messages" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA "notification" TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "notification"."mail_messages" TO athena_app;
  END IF;
END
$$;
