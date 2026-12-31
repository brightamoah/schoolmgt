ALTER TYPE "academic"."change_kind" ADD VALUE 'learner_admission';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'learner_details';--> statement-breakpoint
ALTER TYPE "academic"."change_kind" ADD VALUE 'payment';--> statement-breakpoint
CREATE TABLE "billing"."reserved_receipts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"tenant_id" uuid NOT NULL,
	"institution_id" uuid NOT NULL,
	"receipt_number" text NOT NULL,
	"device_id" uuid NOT NULL,
	"reserved_by" uuid NOT NULL,
	"reserved_on" date NOT NULL,
	"payment_id" uuid,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing"."reserved_receipts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student"."learners" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_reserved_receipts_number_unique" ON "billing"."reserved_receipts" ("tenant_id","institution_id","receipt_number");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_reserved_receipts_payment_unique" ON "billing"."reserved_receipts" ("payment_id");--> statement-breakpoint
CREATE INDEX "billing_reserved_receipts_device_idx" ON "billing"."reserved_receipts" ("tenant_id","reserved_by","device_id");--> statement-breakpoint
ALTER TABLE "billing"."reserved_receipts" ADD CONSTRAINT "reserved_receipts_payment_id_payments_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "billing"."payments"("id") ON DELETE RESTRICT;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "billing"."reserved_receipts" AS PERMISSIVE FOR ALL TO public USING ("billing"."reserved_receipts"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("billing"."reserved_receipts"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "school_scope" ON "billing"."reserved_receipts" AS RESTRICTIVE FOR ALL TO public USING ((nullif(current_setting('app.institution_ids', true), '') is null or "billing"."reserved_receipts"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[]))) WITH CHECK ((nullif(current_setting('app.institution_ids', true), '') is null or "billing"."reserved_receipts"."institution_id" = any(nullif(current_setting('app.institution_ids', true), '')::uuid[])));--> statement-breakpoint
ALTER TABLE "billing"."reserved_receipts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    GRANT SELECT, INSERT, UPDATE ON "billing"."reserved_receipts" TO athena_app;
    REVOKE DELETE ON "billing"."reserved_receipts" FROM athena_app;
  END IF;
END
$$;
