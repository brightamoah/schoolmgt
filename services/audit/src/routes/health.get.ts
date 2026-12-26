import { createHealthResponse } from "@athena/contracts/health";
import { defineHandler, defineRouteMeta } from "nitro";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Health check",
    description: "Liveness probe for the audit service.",
    operationId: "getAuditHealth",
    responses: {
      200: { description: "Service is healthy" },
    },
  },
});

export default defineHandler(() => createHealthResponse("audit", "0.1.0"));
