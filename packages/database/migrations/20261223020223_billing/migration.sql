CREATE SCHEMA "billing";
--> statement-breakpoint
CREATE TYPE "billing"."number_kind" AS ENUM('invoice', 'receipt');--> statement-breakpoint
CREATE TYPE "billing"."fee_audience" AS ENUM('all', 'day', 'boarding');--> statement-breakpoint
CREATE TYPE "billing"."fee_category" AS ENUM('tuition', 'admission', 'boarding', 'feeding', 'transport', 'examination', 'books', 'uniform', 'association', 'facilities', 'other');--> statement-breakpoint
CREATE TYPE "billing"."invoice_line_kind" AS ENUM('charge', 'discount');--> statement-breakpoint
CREATE TYPE "billing"."invoice_status" AS ENUM('issued', 'cancelled');--> statement-breakpoint
CREATE TYPE "billing"."payment_method" AS ENUM('cash', 'mobile_money', 'bank_transfer', 'bank_deposit', 'card', 'cheque', 'other');--> statement-breakpoint
CREATE TYPE "billing"."payment_status" AS ENUM('recorded', 'reversed');--> statement-breakpoint
CREATE TABLE "billing"."fee_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"fee_structure_id" uuid NOT NULL,
	"category" "billing"."fee_category" NOT NULL,
	"description" text NOT NULL,
	"audience" "billing"."fee_audience" DEFAULT 'all'::"billing"."fee_audience" NOT NULL,
	"amount_minor" bigint NOT NULL,
	"sequence" smallint NOT NULL,
	CONSTRAINT "billing_fee_lines_amount_check" CHECK ("amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "billing"."fee_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."fee_structure_levels" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"fee_structure_id" uuid NOT NULL,
	"level_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing"."fee_structure_levels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."fee_structures" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"academic_period_id" uuid,
	"name" text NOT NULL,
	"currency" text NOT NULL,
	"due_on" date NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_fee_structures_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "billing"."fee_structures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."number_counters" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"kind" "billing"."number_kind" NOT NULL,
	"year" smallint NOT NULL,
	"last_value" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing"."number_counters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"kind" "billing"."invoice_line_kind" DEFAULT 'charge'::"billing"."invoice_line_kind" NOT NULL,
	"category" "billing"."fee_category" NOT NULL,
	"description" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_invoice_lines_amount_check" CHECK ("amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "billing"."invoice_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."invoices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"fee_structure_id" uuid,
	"academic_year_id" uuid,
	"invoice_number" text NOT NULL,
	"title" text NOT NULL,
	"currency" text NOT NULL,
	"issued_on" date NOT NULL,
	"due_on" date NOT NULL,
	"status" "billing"."invoice_status" DEFAULT 'issued'::"billing"."invoice_status" NOT NULL,
	"total_minor" bigint NOT NULL,
	"paid_minor" bigint DEFAULT 0 NOT NULL,
	"balance_minor" bigint GENERATED ALWAYS AS (total_minor - paid_minor) STORED NOT NULL,
	"issued_by" uuid NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_invoices_amounts_check" CHECK ("total_minor" >= 0 and "paid_minor" between 0 and "total_minor"),
	CONSTRAINT "billing_invoices_due_check" CHECK ("due_on" >= "issued_on"),
	CONSTRAINT "billing_invoices_cancelled_check" CHECK ("status" = 'issued' or ("cancel_reason" is not null and "paid_minor" = 0))
);
--> statement-breakpoint
ALTER TABLE "billing"."invoices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."payment_allocations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"payment_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "billing_payment_allocations_amount_check" CHECK ("amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "billing"."payment_allocations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "billing"."payments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"receipt_number" text NOT NULL,
	"request_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"method" "billing"."payment_method" NOT NULL,
	"reference" text,
	"paid_by" text,
	"note" text,
	"received_on" date NOT NULL,
	"received_by" uuid NOT NULL,
	"status" "billing"."payment_status" DEFAULT 'recorded'::"billing"."payment_status" NOT NULL,
	"reversed_at" timestamp with time zone,
	"reversed_by" uuid,
	"reversal_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_payments_amount_check" CHECK ("amount_minor" > 0),
	CONSTRAINT "billing_payments_reversed_check" CHECK ("status" = 'recorded' or "reversal_reason" is not null)
);
--> statement-breakpoint
ALTER TABLE "billing"."payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "billing_fee_lines_structure_idx" ON "billing"."fee_lines" ("tenant_id","fee_structure_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_fee_structure_levels_unique" ON "billing"."fee_structure_levels" ("tenant_id","fee_structure_id","level_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_fee_structures_name_unique" ON "billing"."fee_structures" ("tenant_id","academic_year_id",lower("name"));--> statement-breakpoint
CREATE INDEX "billing_fee_structures_institution_idx" ON "billing"."fee_structures" ("tenant_id","institution_id","academic_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_number_counters_unique" ON "billing"."number_counters" ("tenant_id","institution_id","kind","year");--> statement-breakpoint
CREATE INDEX "billing_invoice_lines_invoice_idx" ON "billing"."invoice_lines" ("tenant_id","invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_invoices_number_unique" ON "billing"."invoices" ("tenant_id","institution_id","invoice_number");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_invoices_structure_learner_unique" ON "billing"."invoices" ("tenant_id","fee_structure_id","learner_id") WHERE "status" = 'issued';--> statement-breakpoint
CREATE INDEX "billing_invoices_learner_idx" ON "billing"."invoices" ("tenant_id","learner_id","due_on");--> statement-breakpoint
CREATE INDEX "billing_invoices_institution_idx" ON "billing"."invoices" ("tenant_id","institution_id","status","due_on");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payment_allocations_unique" ON "billing"."payment_allocations" ("tenant_id","payment_id","invoice_id");--> statement-breakpoint
CREATE INDEX "billing_payment_allocations_invoice_idx" ON "billing"."payment_allocations" ("tenant_id","invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payments_receipt_unique" ON "billing"."payments" ("tenant_id","institution_id","receipt_number");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payments_request_unique" ON "billing"."payments" ("tenant_id","request_id");--> statement-breakpoint
CREATE INDEX "billing_payments_learner_idx" ON "billing"."payments" ("tenant_id","learner_id","received_on");--> statement-breakpoint
CREATE INDEX "billing_payments_institution_idx" ON "billing"."payments" ("tenant_id","institution_id","received_on");--> statement-breakpoint
ALTER TABLE "billing"."fee_lines" ADD CONSTRAINT "fee_lines_fee_structure_id_fee_structures_id_fkey" FOREIGN KEY ("fee_structure_id") REFERENCES "billing"."fee_structures"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing"."fee_structure_levels" ADD CONSTRAINT "fee_structure_levels_fee_structure_id_fee_structures_id_fkey" FOREIGN KEY ("fee_structure_id") REFERENCES "billing"."fee_structures"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing"."fee_structure_levels" ADD CONSTRAINT "fee_structure_levels_level_id_education_levels_id_fkey" FOREIGN KEY ("level_id") REFERENCES "academic"."education_levels"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."fee_structures" ADD CONSTRAINT "fee_structures_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."fee_structures" ADD CONSTRAINT "fee_structures_academic_period_id_academic_periods_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic"."academic_periods"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "billing"."invoices"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."invoices" ADD CONSTRAINT "invoices_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."invoices" ADD CONSTRAINT "invoices_fee_structure_id_fee_structures_id_fkey" FOREIGN KEY ("fee_structure_id") REFERENCES "billing"."fee_structures"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."invoices" ADD CONSTRAINT "invoices_academic_year_id_academic_years_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic"."academic_years"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_payments_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "billing"."payments"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."payment_allocations" ADD CONSTRAINT "payment_allocations_invoice_id_invoices_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "billing"."invoices"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing"."payments" ADD CONSTRAINT "payments_learner_id_learners_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "student"."learners"("id") ON DELETE RESTRICT;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."fee_lines" AS PERMISSIVE FOR ALL TO public USING ("billing"."fee_lines"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."fee_lines"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."fee_structure_levels" AS PERMISSIVE FOR ALL TO public USING ("billing"."fee_structure_levels"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."fee_structure_levels"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."fee_structures" AS PERMISSIVE FOR ALL TO public USING ("billing"."fee_structures"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."fee_structures"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."number_counters" AS PERMISSIVE FOR ALL TO public USING ("billing"."number_counters"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."number_counters"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."invoice_lines" AS PERMISSIVE FOR ALL TO public USING ("billing"."invoice_lines"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."invoice_lines"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."invoices" AS PERMISSIVE FOR ALL TO public USING ("billing"."invoices"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."invoices"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."payment_allocations" AS PERMISSIVE FOR ALL TO public USING ("billing"."payment_allocations"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."payment_allocations"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."payments" AS PERMISSIVE FOR ALL TO public USING ("billing"."payments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."payments"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "billing"."fee_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."fee_structure_levels" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."fee_structures" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."number_counters" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."invoice_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."invoices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."payment_allocations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."payments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT USAGE ON SCHEMA billing TO athena_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA billing TO athena_app;
  END IF;
END
$$;
