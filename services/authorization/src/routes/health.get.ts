import { createHealthResponse } from "@athena/contracts/health";
import { defineHandler, defineRouteMeta } from "nitro";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Health check",
    description: "Liveness probe for the authorization service.",
    operationId: "getAuthorizationHealth",
    responses: {
      200: { description: "Service is healthy" },
    },
  },
});

export default defineHandler(() => createHealthResponse("authorization", "0.1.0"));
