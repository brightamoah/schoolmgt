CREATE TYPE "billing"."number_reset" AS ENUM('yearly', 'never');--> statement-breakpoint
ALTER TYPE "notification"."mail_template" ADD VALUE 'invoice' BEFORE 'mail_test';--> statement-breakpoint
CREATE TABLE "billing"."number_formats" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"kind" "billing"."number_kind" NOT NULL,
	"pattern" text NOT NULL,
	"digits" smallint NOT NULL,
	"reset" "billing"."number_reset" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_number_formats_pattern_check" CHECK (position('{NUMBER}' in "pattern") > 0),
	CONSTRAINT "billing_number_formats_digits_check" CHECK ("digits" between 1 and 8)
);
--> statement-breakpoint
ALTER TABLE "billing"."number_formats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing"."invoice_designs" ADD COLUMN "paid_color" text;--> statement-breakpoint
ALTER TABLE "billing"."invoice_designs" ADD COLUMN "balance_color" text;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_number_formats_unique" ON "billing"."number_formats" ("tenant_id","institution_id","kind");--> statement-breakpoint
ALTER TABLE "billing"."invoice_designs" ADD CONSTRAINT "billing_invoice_designs_amount_colors_check" CHECK (("paid_color" is null or "paid_color" ~ '^#[0-9a-f]{6}$') and ("balance_color" is null or "balance_color" ~ '^#[0-9a-f]{6}$'));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."number_formats" AS PERMISSIVE FOR ALL TO public USING ("billing"."number_formats"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."number_formats"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "billing"."number_formats" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "billing"."number_formats" TO athena_app;
  END IF;
END
$$;
