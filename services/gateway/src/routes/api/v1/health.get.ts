import { createHealthResponse } from "@athena/contracts/health";
import { defineEventHandler } from "h3";
import { defineRouteMeta } from "nitropack/runtime";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Public API health check",
    description: "Liveness probe for the public API surface.",
    operationId: "getGatewayApiHealth",
    responses: {
      200: { description: "Gateway API is healthy" },
    },
  },
});

export default defineEventHandler(() => createHealthResponse("gateway-api", "0.1.0"));
