import type { NuxtApp } from "#app";
import { freshness } from "./freshness";

const queue = new Set<string>();

/** Loads `keys` again while the page keeps showing what it has. Never while someone is typing in a form. */
export function refreshInBackground(nuxtApp: NuxtApp, keys: string[]) {
  if (import.meta.server || keys.length === 0) return;
  const waiting = queue.size > 0;
  for (const key of keys) queue.add(key);
  if (waiting) return;

  // After the page that asked has finished setting up, so its requests listen for the refresh.
  setTimeout(() => {
    const due = [...queue];
    queue.clear();
    void nuxtApp.runWithContext(() => {
      if (!useHasUnsavedChanges().value) return refreshNuxtData(due);
    });
  }, 0);
}

/**
 * Shows data that was loaded before at once, so moving between pages never waits. When something was
 * saved since, or the data is older than a minute, it is loaded again in the background.
 */
export function getCachedFetchData<T>(
  key: string,
  nuxtApp: NuxtApp,
  ctx: { cause: string },
): T | undefined {
  const refreshing = ctx.cause === "refresh:manual" || ctx.cause === "refresh:hook";
  const cached = refreshing
    ? undefined
    : (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as T | undefined;
  if (import.meta.server) return cached;

  if (cached === undefined || nuxtApp.isHydrating || !freshness.known(key)) freshness.loaded(key);
  else if (freshness.stale(key)) refreshInBackground(nuxtApp, [key]);
  return cached;
}

/** Like `getCachedFetchData`, for data that changes by itself: shown at once and always loaded again. */
export function getLiveFetchData<T>(key: string, nuxtApp: NuxtApp, ctx: { cause: string }): T | undefined {
  const cached = getCachedFetchData<T>(key, nuxtApp, ctx);
  if (import.meta.client && cached !== undefined && !nuxtApp.isHydrating) refreshInBackground(nuxtApp, [key]);
  return cached;
}
