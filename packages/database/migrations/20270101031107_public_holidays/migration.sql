CREATE TABLE "scheduling"."holiday_years" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scheduling"."holiday_years" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "scheduling"."activities" ALTER COLUMN "created_by_user_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "scheduling_holiday_years_unique" ON "scheduling"."holiday_years" ("tenant_id","institution_id","year");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "scheduling"."holiday_years" AS PERMISSIVE FOR ALL TO public USING ("scheduling"."holiday_years"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("scheduling"."holiday_years"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "scheduling"."holiday_years" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "scheduling"."holiday_years"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "scheduling"."holiday_years"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
ALTER TABLE "scheduling"."holiday_years" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT ON "scheduling"."holiday_years" TO athena_app;
    REVOKE UPDATE, DELETE ON "scheduling"."holiday_years" FROM athena_app;
  END IF;
END
$$;
