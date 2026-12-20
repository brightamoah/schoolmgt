CREATE SCHEMA "notification";
--> statement-breakpoint
CREATE TYPE "identity"."auth_token_purpose" AS ENUM('email_verification', 'password_reset');--> statement-breakpoint
CREATE TYPE "notification"."mail_provider" AS ENUM('smtp');--> statement-breakpoint
CREATE TYPE "notification"."mail_status" AS ENUM('active', 'disabled');--> statement-breakpoint
CREATE TABLE "identity"."auth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" "identity"."auth_token_purpose" NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification"."mail_settings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"provider" "notification"."mail_provider" DEFAULT 'smtp'::"notification"."mail_provider" NOT NULL,
	"status" "notification"."mail_status" DEFAULT 'active'::"notification"."mail_status" NOT NULL,
	"host" text NOT NULL,
	"port" integer NOT NULL,
	"secure" boolean DEFAULT true NOT NULL,
	"username" text NOT NULL,
	"password_ciphertext" text NOT NULL,
	"password_key_version" integer DEFAULT 1 NOT NULL,
	"from_name" text NOT NULL,
	"from_email" text NOT NULL,
	"reply_to" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ADD COLUMN "self_signup_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "identity_auth_tokens_user_purpose_idx" ON "identity"."auth_tokens" ("user_id","purpose","used_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_mail_settings_tenant_unique" ON "notification"."mail_settings" ("tenant_id");--> statement-breakpoint
ALTER TABLE "identity"."auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;