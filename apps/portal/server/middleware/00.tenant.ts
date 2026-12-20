/** Resolves the tenant for every page and API request (see `resolveTenant`). */
export default defineEventHandler(async (event) => {
  if (isPublicAssetPath(event.path)) return;
  await resolveTenant(event);
});
