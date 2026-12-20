import { serviceMetadata } from "@athena/platform";
import { defineEventHandler } from "h3";
import { defineRouteMeta } from "nitropack/runtime";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Service metadata",
    description: "Returns the service name, version and architecture.",
    operationId: "getNotificationMetadata",
    responses: {
      200: { description: "Service metadata" },
    },
  },
});

export default defineEventHandler(() => serviceMetadata("notification", "0.1.0"));
