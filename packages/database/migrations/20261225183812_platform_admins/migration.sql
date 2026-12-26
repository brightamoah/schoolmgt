CREATE TABLE "identity"."platform_admins" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."platform_admins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identity"."platform_admins" ADD CONSTRAINT "platform_admins_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "read_only" ON "identity"."platform_admins" AS PERMISSIVE FOR SELECT TO public USING (true);
--> statement-breakpoint
ALTER TABLE "identity"."platform_admins" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'athena_app') THEN
    REVOKE ALL ON "identity"."platform_admins" FROM athena_app;
    GRANT SELECT ON "identity"."platform_admins" TO athena_app;
  END IF;
END
$$;
