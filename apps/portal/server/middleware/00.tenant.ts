import { defineHandler } from "nuxt/server";

/** Resolves the tenant for every page and API request (see `resolveTenant`). */
export default defineHandler(async (event) => {
  if (isPublicAssetPath(event.url.pathname)) return;
  await resolveTenant(event);
});
