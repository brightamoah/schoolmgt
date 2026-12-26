import { sql } from "drizzle-orm";
import { pgPolicy } from "drizzle-orm/pg-core";
import { identitySchema, users } from "./users";

/**
 * People who run the whole system and may create schools. It is not a school role: nothing in the
 * app can grant it. The only policy allows reading, so the services' role cannot add or remove
 * anyone; rows are written by hand as the database owner (hosting guide, section 6.2).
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
