import { createHealthResponse } from "@athena/contracts/health";
import { defineHandler, defineRouteMeta } from "nitro";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Health check",
    description: "Liveness probe for the academic service.",
    operationId: "getAcademicHealth",
    responses: {
      200: { description: "Service is healthy" },
    },
  },
});

export default defineHandler(() => createHealthResponse("academic", "0.1.0"));
