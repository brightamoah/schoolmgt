import { serviceMetadata } from "@athena/platform";
import { defineHandler, defineRouteMeta } from "nitro";

defineRouteMeta({
  openAPI: {
    tags: ["system"],
    summary: "Service metadata",
    description: "Returns the service name, version and architecture.",
    operationId: "getTranslationMetadata",
    responses: {
      200: { description: "Service metadata" },
    },
  },
});

export default defineHandler(() => serviceMetadata("translation", "0.1.0"));
