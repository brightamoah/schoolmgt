import type { DbClient } from "@athena/database";
import { consoleEvents } from "@athena/database";

export type ConsoleEventValues = Omit<typeof consoleEvents.$inferInsert, "id" | "createdAt">;

export async function insertConsoleEvent(db: DbClient, values: ConsoleEventValues) {
  await db.insert(consoleEvents).values(values);
}

/** Newest first. */
export async function listConsoleEvents(db: DbClient, page: { limit: number; offset: number }) {
  return db.query.consoleEvents.findMany({
    orderBy: { createdAt: "desc", id: "desc" },
    ...page,
  });
}

export async function countConsoleEvents(db: DbClient) {
  return db.$count(consoleEvents);
}
