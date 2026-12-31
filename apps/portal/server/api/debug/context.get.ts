import { defineRouteMeta } from "nitro";
import { createError, defineHandler, getRequestHeader } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["System"],
    summary: "Inspect resolved tenant context (dev only)",
  },
});

export default defineHandler(async (event) => {
  if (!import.meta.dev) {
    throw createError({ status: 404, statusText: "NOT_FOUND" });
  }

  const host = getRequestHeader(event, "host") ?? "";

  try {
    const tenant = await resolveTenant(event);
    return { host, tenant };
  }
  catch (error) {
    return {
      host,
      error: error instanceof Error
        ? error.message
        : String(error),
    };
  }
});
