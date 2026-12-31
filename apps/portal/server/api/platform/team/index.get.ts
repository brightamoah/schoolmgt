import { teamResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "List platform operators",
  },
});

export default defineHandler(event => consoleRequest(
  event,
  requireOperator(event, "owner").sessionId,
  { method: "GET", path: "team" },
  payload => teamResponseSchema.parse(payload),
));
