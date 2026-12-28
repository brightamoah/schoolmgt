import { consoleSessionSchema, operatorResponseSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { requireOperator, toOperator } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Who a console session belongs to",
    operationId: "consoleSession",
    responses: {
      200: { description: "Signed in" },
      401: { description: "CONSOLE_SESSION_INVALID" },
    },
  },
});

export default defineHandler(async (event) => {
  const { session_id: sessionId } = await getValidatedQuery(event, consoleSessionSchema.parse);
  return operatorResponseSchema.parse({
    data: toOperator(await requireOperator(getDatabase(event), sessionId)),
  });
});
