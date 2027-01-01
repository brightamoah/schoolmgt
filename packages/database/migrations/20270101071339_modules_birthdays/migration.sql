CREATE TYPE "tenant"."module" AS ENUM('admissions', 'attendance', 'timetable', 'assessment', 'fees', 'announcements');--> statement-breakpoint
ALTER TYPE "platform"."console_action" ADD VALUE 'school_modules' BEFORE 'school_suspended';--> statement-breakpoint
ALTER TABLE "identity"."memberships" ADD COLUMN "date_of_birth" date;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "disabled_modules" "tenant"."module"[] DEFAULT '{}'::"tenant"."module"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."tenants" ADD COLUMN "blocked_modules" "tenant"."module"[] DEFAULT '{}'::"tenant"."module"[] NOT NULL;