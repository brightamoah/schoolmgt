CREATE TYPE "billing"."invoice_layout" AS ENUM('classic', 'banner', 'centered');--> statement-breakpoint
CREATE TYPE "billing"."paper_size" AS ENUM('a4', 'a5', 'letter');--> statement-breakpoint
CREATE TABLE "billing"."invoice_designs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"layout" "billing"."invoice_layout" DEFAULT 'classic'::"billing"."invoice_layout" NOT NULL,
	"paper_size" "billing"."paper_size" DEFAULT 'a4'::"billing"."paper_size" NOT NULL,
	"accent_color" text,
	"show_logo" boolean DEFAULT true NOT NULL,
	"show_contact" boolean DEFAULT true NOT NULL,
	"show_balance" boolean DEFAULT true NOT NULL,
	"heading" text,
	"payment_instructions" text,
	"footer_note" text,
	"signature_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_invoice_designs_accent_check" CHECK ("accent_color" is null or "accent_color" ~ '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "billing"."invoice_designs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."learners" ADD COLUMN "photo_ref" text;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_invoice_designs_institution_unique" ON "billing"."invoice_designs" ("tenant_id","institution_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."invoice_designs" AS PERMISSIVE FOR ALL TO public USING ("billing"."invoice_designs"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."invoice_designs"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "billing"."invoice_designs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "billing"."invoice_designs" TO athena_app;
  END IF;
END
$$;
