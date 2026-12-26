CREATE TYPE "identity"."family_subject" AS ENUM('guardian', 'learner');--> statement-breakpoint
ALTER TABLE "identity"."invitations" ADD COLUMN "subject_type" "identity"."family_subject";--> statement-breakpoint
ALTER TABLE "identity"."invitations" ADD COLUMN "subject_id" uuid;--> statement-breakpoint
ALTER TABLE "student"."learners" ADD COLUMN "user_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "student_learners_user_unique" ON "student"."learners" ("tenant_id","user_id") WHERE "user_id" is not null;