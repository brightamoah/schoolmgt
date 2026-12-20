import { createHealthResponse } from "@athena/contracts/health";
import { defineEventHandler } from "h3";
import { defineRouteMeta } from "nitropack/runtime";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Health check",
    description: "Liveness probe for the identity service.",
    operationId: "getIdentityHealth",
    responses: {
      200: { description: "Service is healthy" },
    },
  },
});

export default defineEventHandler(() => createHealthResponse("identity", "0.1.0"));
