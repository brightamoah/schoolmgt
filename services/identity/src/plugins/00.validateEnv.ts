import { definePlugin } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";

export default definePlugin(() => {
  const config = useRuntimeConfig();
  const internalServiceToken = config["internalServiceToken"];

  if (typeof internalServiceToken !== "string" || internalServiceToken.length < 32) {
    throw new Error("NITRO_INTERNAL_SERVICE_TOKEN is required and must be at least 32 characters.");
  }
  const databaseUrl = config["databaseUrl"];
  const notificationServiceUrl = config["notificationServiceUrl"];

  if (import.meta.dev && (typeof databaseUrl !== "string" || databaseUrl.length === 0)) {
    throw new Error("NITRO_DATABASE_URL is required for local service development.");
  }

  if (
    import.meta.dev
      && (typeof notificationServiceUrl !== "string" || notificationServiceUrl.length === 0)
  ) {
    throw new Error("NITRO_NOTIFICATION_SERVICE_URL is required for local service development.");
  }
});
