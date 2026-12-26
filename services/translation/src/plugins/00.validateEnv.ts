import { definePlugin } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";

export default definePlugin(() => {
  const config = useRuntimeConfig();
  const internalServiceToken = config["internalServiceToken"];

  if (typeof internalServiceToken !== "string" || internalServiceToken.length < 32) {
    throw new Error("NITRO_INTERNAL_SERVICE_TOKEN is required and must be at least 32 characters.");
  }

  const key = config["deeplApiKey"];
  const endpoint = config["deeplApiUrl"];

  if (typeof key !== "string" || key.length === 0) {
    throw new Error("NITRO_DEEPL_API_KEY is required.");
  }

  if (endpoint && (typeof endpoint !== "string" || !endpoint.startsWith("https://") || !URL.canParse(endpoint))) {
    throw new Error("NITRO_DEEPL_API_URL must be an https URL when set.");
  }
});
