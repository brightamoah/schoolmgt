import { teamResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

export default defineHandler(event => consoleRequest(
  event,
  requireOperator(event, "owner").sessionId,
  { method: "GET", path: "team" },
  payload => teamResponseSchema.parse(payload),
));
