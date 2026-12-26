import type { NuxtApp } from "#app";

/**
 * Serves cached Nuxt payload data across client navigations while still bypassing the cache on
 * explicit manual or hook refreshes.
 */
export function getCachedFetchData<T>(
  key: string,
  nuxtApp: NuxtApp,
  ctx: { cause: string },
): T | undefined {
  if (ctx.cause === "refresh:manual" || ctx.cause === "refresh:hook") {
    return undefined;
  }
  return (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as T | undefined;
}
