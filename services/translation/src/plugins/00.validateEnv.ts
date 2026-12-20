import { defineNitroPlugin, useRuntimeConfig } from "nitropack/runtime";

export default defineNitroPlugin(() => {
  const config = useRuntimeConfig();
  const internalServiceToken = config["internalServiceToken"];

  if (typeof internalServiceToken !== "string" || internalServiceToken.length < 32) {
    throw new Error("NITRO_INTERNAL_SERVICE_TOKEN is required and must be at least 32 characters.");
  }
  const key = config["azureTranslatorKey"];
  const endpoint = config["azureTranslatorEndpoint"];

  if (typeof key !== "string" || key.length === 0) {
    throw new Error("NITRO_AZURE_TRANSLATOR_KEY is required.");
  }

  if (typeof endpoint !== "string" || !URL.canParse(endpoint)) {
    throw new Error("NITRO_AZURE_TRANSLATOR_ENDPOINT must be a valid URL.");
  }
});
