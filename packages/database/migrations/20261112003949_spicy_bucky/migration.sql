CREATE TYPE "identity"."membership_role" AS ENUM('tenant_admin', 'institution_admin', 'principal', 'registrar', 'admissions_officer', 'teacher', 'teaching_assistant', 'finance_officer', 'bursar', 'hr_officer', 'payroll_officer', 'librarian', 'transport_manager', 'hostel_warden', 'nurse', 'counselor', 'guardian', 'learner', 'auditor', 'integration');--> statement-breakpoint
CREATE TYPE "identity"."membership_status" AS ENUM('invited', 'active', 'disabled');--> statement-breakpoint
CREATE TYPE "identity"."user_status" AS ENUM('invited', 'active', 'suspended', 'deactivated');--> statement-breakpoint
CREATE TYPE "tenant"."tenant_status" AS ENUM('trial', 'active', 'past_due', 'suspended', 'offboarding', 'deleted');--> statement-breakpoint
ALTER TABLE "identity"."memberships" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "identity"."memberships" ALTER COLUMN "role" SET DATA TYPE "identity"."membership_role" USING "role"::"identity"."membership_role";--> statement-breakpoint
ALTER TABLE "identity"."memberships" ALTER COLUMN "role" SET DEFAULT 'learner'::"identity"."membership_role";--> statement-breakpoint
ALTER TABLE "identity"."memberships" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "identity"."memberships" ALTER COLUMN "status" SET DATA TYPE "identity"."membership_status" USING "status"::"identity"."membership_status";--> statement-breakpoint
ALTER TABLE "identity"."memberships" ALTER COLUMN "status" SET DEFAULT 'active'::"identity"."membership_status";--> statement-breakpoint
ALTER TABLE "identity"."users" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "identity"."users" ALTER COLUMN "status" SET DATA TYPE "identity"."user_status" USING "status"::"identity"."user_status";--> statement-breakpoint
ALTER TABLE "identity"."users" ALTER COLUMN "status" SET DEFAULT 'active'::"identity"."user_status";--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ALTER COLUMN "status" SET DATA TYPE "tenant"."tenant_status" USING "status"::"tenant"."tenant_status";--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ALTER COLUMN "status" SET DEFAULT 'active'::"tenant"."tenant_status";