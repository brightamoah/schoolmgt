import { consoleSessionSchema, okResponseSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { deleteOperatorSession } from "../../../../../queries/platform/operators";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "End a console session",
    operationId: "consoleLogout",
    responses: {
      200: { description: "Ended" },
    },
  },
});

export default defineHandler(async (event) => {
  const { session_id: sessionId } = await readValidatedBody(event, consoleSessionSchema.parse);
  await withConsole(getDatabase(event), tx => deleteOperatorSession(tx, sessionId));
  return okResponseSchema.parse({ ok: true });
});
