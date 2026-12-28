import type { ConsoleEventListResponse } from "@athena/contracts";
import { consoleEventListWithSessionQuerySchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countConsoleEvents, listConsoleEvents } from "../../../../queries/platform/events";
import { requireOperator } from "../../../../utils/console";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "What happened in the owner console",
    operationId: "listConsoleEvents",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN: only owners" },
    },
  },
});

export default defineHandler(async (event): Promise<ConsoleEventListResponse> => {
  const query = await getValidatedQuery(event, consoleEventListWithSessionQuerySchema.parse);
  const db = getDatabase(event);
  await requireOperator(db, query.session_id, "owner");

  return withConsole(db, async (tx) => {
    const rows = await listConsoleEvents(tx, {
      limit: query.page_size,
      offset: (query.page - 1) * query.page_size,
    });
    return {
      data: rows.map(row => ({
        id: row.id,
        action: row.action,
        operator_name: row.operatorName,
        subject: row.subject,
        ip: row.ip,
        created_at: row.createdAt.toISOString(),
      })),
      meta: {
        total: await countConsoleEvents(tx),
        page: query.page,
        page_size: query.page_size,
      },
    };
  });
});
