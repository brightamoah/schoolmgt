-- Logos used to be stored as embedded images. They now live in the private R2 bucket, so embedded
-- ones are cleared here and must be uploaded again in Settings > Institution.
UPDATE "tenant"."tenants" SET "logo_url" = NULL WHERE "logo_url" NOT LIKE 'r2://files/tenants/%';--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ADD CONSTRAINT "tenants_logo_ref_check" CHECK ("logo_url" like 'r2://files/tenants/%');