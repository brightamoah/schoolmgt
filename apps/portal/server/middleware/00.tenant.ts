import { defineHandler } from "nuxt/server";

/** Resolves the school for every page and API request (see `resolveAddress`). */
export default defineHandler(async (event) => {
  if (isPublicAssetPath(event.url.pathname)) return;
  await resolveAddress(event);
});
