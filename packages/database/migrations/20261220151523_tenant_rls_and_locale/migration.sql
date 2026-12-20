CREATE TYPE "tenant"."locale" AS ENUM('en', 'fr', 'es');--> statement-breakpoint
ALTER TABLE "identity"."memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."auth_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification"."mail_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ALTER COLUMN "default_locale" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ALTER COLUMN "default_locale" SET DATA TYPE "tenant"."locale" USING "default_locale"::"tenant"."locale";--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ALTER COLUMN "default_locale" SET DEFAULT 'en'::"tenant"."locale";--> statement-breakpoint
CREATE INDEX "identity_sessions_user_idx" ON "identity"."sessions" ("user_id");--> statement-breakpoint
CREATE INDEX "identity_memberships_user_idx" ON "identity"."memberships" ("user_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."sessions" AS PERMISSIVE FOR ALL TO public USING (("identity"."sessions"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid or "identity"."sessions"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid)) WITH CHECK (("identity"."sessions"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid or "identity"."sessions"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."auth_tokens" AS PERMISSIVE FOR ALL TO public USING (("identity"."auth_tokens"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid or "identity"."auth_tokens"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid)) WITH CHECK (("identity"."auth_tokens"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid or "identity"."auth_tokens"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."memberships" AS PERMISSIVE FOR ALL TO public USING (("identity"."memberships"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid or "identity"."memberships"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid)) WITH CHECK (("identity"."memberships"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid or "identity"."memberships"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "notification"."mail_settings" AS PERMISSIVE FOR ALL TO public USING ("notification"."mail_settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("notification"."mail_settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "identity"."memberships" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."auth_tokens" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification"."mail_settings" FORCE ROW LEVEL SECURITY;
