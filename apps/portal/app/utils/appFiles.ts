/**
 * Keeps the app itself on this device (`public/sw.js`), so it opens without internet. While developing only
 * the empty page is kept: the code changes all the time, and its server runs on the same computer.
 */
export async function prepareAppFiles(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
    const { active } = await navigator.serviceWorker.ready;
    if (import.meta.dev) {
      active?.postMessage({ type: "prepare-development" });
      return;
    }
    // What this page has loaded, such as its language, is not in the list of the build.
    const loaded = performance.getEntriesByType("resource")
      .map(entry => new URL(entry.name))
      .filter(url => url.origin === location.origin && /^\/(?:_nuxt|_fonts|_i18n)\//.test(url.pathname))
      .map(url => url.pathname + url.search);
    active?.postMessage({ type: "prepare", files: loaded });
  }
  catch {
    // Without it the app still works while there is a connection.
  }
}

/** Pages whose code and data are on the device. */
const OFFLINE_PAGES = new Set([
  "attendance",
  "attendance-register",
  "assessment",
  "assessment-id",
  "schedule",
  "learners",
  "learners-id",
  "academics-classes",
  "fees-payments",
  "fees-receipt",
  "settings-offline",
  "auth-offline",
]);

export function opensOffline(routeName: unknown): boolean {
  return OFFLINE_PAGES.has(String(routeName ?? "").split("___")[0]!);
}
