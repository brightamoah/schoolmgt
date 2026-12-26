CREATE TYPE "tenant"."boarding_type" AS ENUM('day', 'boarding', 'day_and_boarding');--> statement-breakpoint
CREATE TYPE "tenant"."education_stage" AS ENUM('creche', 'nursery', 'kindergarten', 'primary', 'lower_secondary', 'upper_secondary', 'sixth_form', 'tertiary', 'vocational');--> statement-breakpoint
CREATE TYPE "tenant"."education_system" AS ENUM('ghana', 'nigeria', 'british', 'american', 'ib', 'francophone', 'custom');--> statement-breakpoint
CREATE TYPE "tenant"."gender_policy" AS ENUM('mixed', 'boys', 'girls');--> statement-breakpoint
CREATE TYPE "tenant"."group_term" AS ENUM('class', 'stream', 'section', 'arm', 'form', 'homeroom', 'group', 'cohort', 'room');--> statement-breakpoint
CREATE TYPE "tenant"."level_term" AS ENUM('class', 'grade', 'form', 'year', 'level', 'stage', 'age_group');--> statement-breakpoint
CREATE TYPE "tenant"."ownership_type" AS ENUM('public', 'private', 'mission', 'community', 'international');--> statement-breakpoint
CREATE TYPE "tenant"."subject_term" AS ENUM('subject', 'course', 'learning_area', 'unit', 'module');--> statement-breakpoint
ALTER TYPE "tenant"."institution_type" ADD VALUE 'basic' BEFORE 'primary';--> statement-breakpoint
ALTER TABLE "academic"."education_levels" ADD COLUMN "stage" "tenant"."education_stage";--> statement-breakpoint
ALTER TABLE "academic"."education_levels" ADD COLUMN "external_exam" text;--> statement-breakpoint
ALTER TABLE "tenant"."campuses" ADD COLUMN "district" text;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "education_system" "tenant"."education_system" DEFAULT 'custom'::"tenant"."education_system" NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "stages" "tenant"."education_stage"[] DEFAULT '{}'::"tenant"."education_stage"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "level_term" "tenant"."level_term" DEFAULT 'grade'::"tenant"."level_term" NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "group_term" "tenant"."group_term" DEFAULT 'class'::"tenant"."group_term" NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "subject_term" "tenant"."subject_term" DEFAULT 'subject'::"tenant"."subject_term" NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "ownership" "tenant"."ownership_type";--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "gender_policy" "tenant"."gender_policy";--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "boarding" "tenant"."boarding_type";--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "registration_number" text;--> statement-breakpoint
ALTER TABLE "tenant"."institutions" ADD COLUMN "district" text;--> statement-breakpoint
-- Existing schools keep the wording they had before vocabulary became a setting.
UPDATE "tenant"."institutions" SET "level_term" = 'age_group', "group_term" = 'room', "subject_term" = 'learning_area' WHERE "type" = 'early_years';--> statement-breakpoint
UPDATE "tenant"."institutions" SET "level_term" = 'level', "group_term" = 'cohort', "subject_term" = 'unit' WHERE "type" IN ('tvet', 'training');--> statement-breakpoint
UPDATE "tenant"."institutions" SET "level_term" = 'year', "group_term" = 'group', "subject_term" = 'course' WHERE "type" IN ('college', 'university');
