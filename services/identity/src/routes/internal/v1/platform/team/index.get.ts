import type { TeamResponse } from "@athena/contracts";
import { consoleSessionSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listOperators } from "../../../../../queries/platform/operators";
import { requireOperator, toTeamMember } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Who can open the owner console",
    operationId: "listTeam",
    responses: {
      200: { description: "Success" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      403: { description: "FORBIDDEN: only owners" },
    },
  },
});

export default defineHandler(async (event): Promise<TeamResponse> => {
  const { session_id: sessionId } = await getValidatedQuery(event, consoleSessionSchema.parse);
  const db = getDatabase(event);
  await requireOperator(db, sessionId, "owner");
  return {
    data: (await withConsole(db, listOperators)).map(toTeamMember),
  };
});
