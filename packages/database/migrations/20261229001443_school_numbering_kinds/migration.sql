ALTER TYPE "billing"."number_kind" ADD VALUE 'admission' BEFORE 'invoice';--> statement-breakpoint
ALTER TYPE "billing"."number_kind" ADD VALUE 'application' BEFORE 'invoice';--> statement-breakpoint
ALTER TYPE "billing"."number_kind" ADD VALUE 'staff' BEFORE 'invoice';