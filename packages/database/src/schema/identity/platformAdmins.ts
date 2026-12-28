import { sql } from "drizzle-orm";
import { pgPolicy } from "drizzle-orm/pg-core";
import { identitySchema, users } from "./users";

/**
 * No longer used: `platform.operators` replaced it, and its rows were copied there. The table stays for one
 * release, because the version still running while a deployment migrates reads it at every session check.
 * TODO: drop it in the next migration.
 */
export const platformAdmins = identitySchema.table(
  "platform_admins",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    userId: t
      .uuid()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  () => [
    pgPolicy("read_only", {
      as: "permissive",
      for: "select",
      using: sql`true`,
    }),
  ],
);
