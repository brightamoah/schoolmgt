CREATE SCHEMA "academic";
--> statement-breakpoint
CREATE TYPE "academic"."period_kind" AS ENUM('term', 'semester', 'trimester', 'quarter', 'block', 'intake', 'session');--> statement-breakpoint
CREATE TYPE "academic"."period_status" AS ENUM('planned', 'active', 'closed');--> statement-breakpoint
CREATE TYPE "academic"."catalog_status" AS ENUM('draft', 'active', 'archived');--> statement-breakpoint
CREATE TYPE "academic"."class_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "academic"."class_teacher_role" AS ENUM('lead', 'co_teacher', 'assistant');--> statement-breakpoint
CREATE TYPE "tenant"."calendar_structure" AS ENUM('terms', 'semesters', 'trimesters', 'quarters', 'blocks', 'rolling', 'year_round');--> statement-breakpoint
CREATE TYPE "tenant"."campus_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "tenant"."institution_status" AS ENUM('active', 'inactive', 'closed');--> statement-breakpoint
CREATE TYPE "tenant"."institution_type" AS ENUM('early_years', 'primary', 'secondary', 'combined', 'tvet', 'college', 'university', 'training');--> statement-breakpoint
CREATE TABLE "academic"."academic_periods" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"kind" "academic"."period_kind" NOT NULL,
	"name" text NOT NULL,
	"sequence" smallint NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"status" "academic"."period_status" DEFAULT 'planned'::"academic"."period_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_periods_dates_check" CHECK ("ends_on" >= "starts_on"),
	CONSTRAINT "academic_periods_sequence_check" CHECK ("sequence" > 0)
);
--> statement-breakpoint
ALTER TABLE "academic"."academic_periods" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."academic_years" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"status" "academic"."period_status" DEFAULT 'planned'::"academic"."period_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_years_dates_check" CHECK ("ends_on" > "starts_on")
);
--> statement-breakpoint
ALTER TABLE "academic"."academic_years" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."class_groups" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"level_id" uuid,
	"programme_id" uuid,
	"campus_id" uuid,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"capacity" smallint,
	"room" text,
	"status" "academic"."class_status" DEFAULT 'active'::"academic"."class_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_class_groups_capacity_check" CHECK ("capacity" is null or "capacity" > 0)
);
--> statement-breakpoint
ALTER TABLE "academic"."class_groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."class_teachers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "academic"."class_teacher_role" DEFAULT 'lead'::"academic"."class_teacher_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic"."class_teachers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."courses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"department" text,
	"credits" numeric(6,2),
	"status" "academic"."catalog_status" DEFAULT 'active'::"academic"."catalog_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_courses_credits_check" CHECK ("credits" is null or "credits" >= 0)
);
--> statement-breakpoint
ALTER TABLE "academic"."courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."education_levels" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"sequence" smallint NOT NULL,
	"age_from" smallint,
	"age_to" smallint,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_levels_age_check" CHECK ("age_from" is null or "age_to" is null or "age_to" >= "age_from")
);
--> statement-breakpoint
ALTER TABLE "academic"."education_levels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "academic"."programmes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"award" text,
	"duration_periods" smallint,
	"credits_required" numeric(7,2),
	"status" "academic"."catalog_status" DEFAULT 'active'::"academic"."catalog_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_programmes_duration_check" CHECK ("duration_periods" is null or "duration_periods" > 0)
);
--> statement-breakpoint
ALTER TABLE "academic"."programmes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identity"."invitations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"role" "identity"."membership_role" NOT NULL,
	"invited_by_user_id" uuid,
	"token_hash" text NOT NULL UNIQUE,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by_user_id" uuid,
	"revoked_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenant"."campuses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"is_main" boolean DEFAULT false NOT NULL,
	"status" "tenant"."campus_status" DEFAULT 'active'::"tenant"."campus_status" NOT NULL,
	"timezone" text,
	"phone" text,
	"address_line1" text,
	"address_line2" text,
	"city" text,
	"region" text,
	"postal_code" text,
	"country_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_campuses_country_check" CHECK ("country_code" is null or "country_code" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
ALTER TABLE "tenant"."campuses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenant"."institutions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"type" "tenant"."institution_type" NOT NULL,
	"calendar_structure" "tenant"."calendar_structure" NOT NULL,
	"status" "tenant"."institution_status" DEFAULT 'active'::"tenant"."institution_status" NOT NULL,
	"timezone" text NOT NULL,
	"currency" text NOT NULL,
	"locale" "tenant"."locale" DEFAULT 'en'::"tenant"."locale" NOT NULL,
	"email" text,
	"phone" text,
	"website" text,
	"address_line1" text,
	"address_line2" text,
	"city" text,
	"region" text,
	"postal_code" text,
	"country_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_institutions_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "tenant_institutions_country_check" CHECK ("country_code" is null or "country_code" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_periods_year_sequence_unique" ON "academic"."academic_periods" ("tenant_id","academic_year_id","sequence");--> statement-breakpoint
CREATE INDEX "academic_periods_year_idx" ON "academic"."academic_periods" ("academic_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_years_institution_name_unique" ON "academic"."academic_years" ("tenant_id","institution_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_years_one_active" ON "academic"."academic_years" ("tenant_id","institution_id") WHERE "status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "academic_class_groups_year_code_unique" ON "academic"."class_groups" ("tenant_id","academic_year_id","code");--> statement-breakpoint
CREATE INDEX "academic_class_groups_institution_idx" ON "academic"."class_groups" ("institution_id","academic_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_class_teachers_unique" ON "academic"."class_teachers" ("tenant_id","class_group_id","user_id");--> statement-breakpoint
CREATE INDEX "academic_class_teachers_user_idx" ON "academic"."class_teachers" ("tenant_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_courses_institution_code_unique" ON "academic"."courses" ("tenant_id","institution_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_levels_institution_code_unique" ON "academic"."education_levels" ("tenant_id","institution_id","code");--> statement-breakpoint
CREATE INDEX "academic_levels_institution_sequence_idx" ON "academic"."education_levels" ("institution_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_programmes_institution_code_unique" ON "academic"."programmes" ("tenant_id","institution_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_invitations_open_unique" ON "identity"."invitations" ("tenant_id","email") WHERE "accepted_at" is null and "revoked_at" is null;--> statement-breakpoint
CREATE INDEX "identity_invitations_tenant_idx" ON "identity"."invitations" ("tenant_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_campuses_institution_code_unique" ON "tenant"."campuses" ("tenant_id","institution_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_campuses_main_unique" ON "tenant"."campuses" ("institution_id") WHERE "is_main";--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_institutions_tenant_code_unique" ON "tenant"."institutions" ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "tenant_institutions_tenant_status_idx" ON "tenant"."institutions" ("tenant_id","status");--> statement-breakpoint
ALTER TABLE "academic"."academic_periods" ADD CONSTRAINT "academic_periods_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "academic"."class_groups" ADD CONSTRAINT "class_groups_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "academic"."class_groups" ADD CONSTRAINT "class_groups_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "academic"."class_groups" ADD CONSTRAINT "class_groups_programme_id_programmes_id_fkey" FOREIGN KEY ("programme_id") REFERENCES "academic"."programmes"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "academic"."class_teachers" ADD CONSTRAINT "class_teachers_class_group_id_class_groups_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "academic"."class_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."invitations" ADD CONSTRAINT "invitations_invited_by_user_id_users_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "identity"."users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "identity"."invitations" ADD CONSTRAINT "invitations_accepted_by_user_id_users_id_fkey" FOREIGN KEY ("accepted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "tenant"."campuses" ADD CONSTRAINT "campuses_institution_id_institutions_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "tenant"."institutions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD CONSTRAINT "institutions_tenant_id_tenants_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."academic_periods" AS PERMISSIVE FOR ALL TO public USING ("academic"."academic_periods"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."academic_periods"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."academic_years" AS PERMISSIVE FOR ALL TO public USING ("academic"."academic_years"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."academic_years"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."class_groups" AS PERMISSIVE FOR ALL TO public USING ("academic"."class_groups"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."class_groups"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."class_teachers" AS PERMISSIVE FOR ALL TO public USING ("academic"."class_teachers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."class_teachers"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."courses" AS PERMISSIVE FOR ALL TO public USING ("academic"."courses"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."courses"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."education_levels" AS PERMISSIVE FOR ALL TO public USING ("academic"."education_levels"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."education_levels"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic"."programmes" AS PERMISSIVE FOR ALL TO public USING ("academic"."programmes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("academic"."programmes"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "identity"."invitations" AS PERMISSIVE FOR ALL TO public USING ("identity"."invitations"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("identity"."invitations"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "tenant"."campuses" AS PERMISSIVE FOR ALL TO public USING ("tenant"."campuses"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenant"."campuses"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "tenant"."institutions" AS PERMISSIVE FOR ALL TO public USING ("tenant"."institutions"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenant"."institutions"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "tenant"."institutions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant"."campuses" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."invitations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."academic_years" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."academic_periods" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."education_levels" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."programmes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."courses" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."class_groups" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "academic"."class_teachers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- The runtime role (no BYPASSRLS) needs access to the new schema and tables. Skipped where the role
-- has not been created yet (fresh local databases); docs/03-data/drizzle-and-migrations.md.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA academic TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA academic, tenant, identity TO athena_app;
  END IF;
END
$$;
