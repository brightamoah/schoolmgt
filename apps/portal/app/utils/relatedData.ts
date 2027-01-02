import type { NuxtApp } from "#app";
import { refreshInBackground } from "./fetchCache";
import { freshness } from "./freshness";

/** A request that filled the cache, so it can be sent again without its page. */
export interface CachedRequest {
  url: string;
  query: Record<string, unknown>;
}

/** What else shows a change made in an area (the part of the address after `/api/`). An area always shows its own. */
const ALSO_CHANGES: Record<string, readonly string[]> = {
  academics: [
    "learners",
    "attendance",
    "assessment",
    "schedule",
    "fees",
    "setup",
    "dashboard",
  ],
  admin: ["institutions", "tenant", "fees"],
  applications: ["learners", "dashboard"],
  assessment: ["learners", "family", "dashboard"],
  attendance: ["learners", "dashboard"],
  fees: ["dashboard"],
  institutions: ["academics", "setup", "dashboard"],
  learners: [
    "academics",
    "attendance",
    "assessment",
    "fees",
    "birthdays",
    "dashboard",
  ],
  account: ["people", "birthdays", "dashboard"],
  people: [
    "academics",
    "organisation",
    "birthdays",
    "dashboard",
  ],
  organisation: ["requests"],
  schedule: ["dashboard"],
  setup: [
    "institutions",
    "academics",
    "learners",
    "dashboard",
  ],
};

export function dataArea(pathname: string): string {
  return /^\/api\/([^/?]+)/.exec(pathname)?.[1] ?? "";
}

/** Whether a change sent to `changed` can alter what `url` answers. */
export function isRelated(changed: string, url: string): boolean {
  const area = dataArea(url);
  const from = dataArea(changed);
  return area !== "" && (area === from || (ALSO_CHANGES[from] ?? []).includes(area));
}

/** Pages opened longest ago are left alone: they load again when somebody returns to them. */
const MOST = 12;
const PARALLEL = 3;
/** Several changes in a row, such as a bulk action, count as one. */
const PAUSE_MS = 600;

const requests = new Map<string, CachedRequest>();
const onScreen = new Map<string, number>();

/** Remembers how `key` was loaded, the most recent last. */
export function rememberRequest(key: string, request: CachedRequest) {
  requests.delete(key);
  requests.set(key, request);
}

/** Counts who shows `key`; the page that shows it reloads it by itself. */
export function showsData(key: string, change: 1 | -1) {
  const count = (onScreen.get(key) ?? 0) + change;
  if (count > 0) onScreen.set(key, count);
  else onScreen.delete(key);
}

let timer: ReturnType<typeof setTimeout> | undefined;
let changes: string[] = [];

/**
 * After a save, loads what other pages keep of the same data again, so it is up to date before anybody
 * opens them. What is on screen is left to its own page, which may hold a form somebody is typing in.
 */
export function updateRelated(nuxtApp: NuxtApp, pathname: string) {
  changes.push(pathname);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const changed = changes;
    changes = [];
    const due = [...requests]
      .filter(([key, { url }]) => key in nuxtApp.payload.data && !onScreen.has(key)
        && freshness.stale(key) && changed.some(path => isRelated(path, url)))
      .slice(-MOST)
      .reverse();
    void Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let next = due.shift(); next; next = due.shift()) await reload(nuxtApp, ...next);
    }));
  }, PAUSE_MS);
}

async function reload(nuxtApp: NuxtApp, key: string, { url, query }: CachedRequest) {
  // Opened in the meantime: its page has already asked for it.
  if (onScreen.has(key)) return;
  const asked = Date.now();
  try {
    const answer: unknown = await $fetch<unknown>(url, { method: "GET", query });
    // Opened, or cleared by signing out, while waiting.
    if (!(key in nuxtApp.payload.data)) return;
    if (onScreen.has(key)) return refreshInBackground(nuxtApp, [key]);
    nuxtApp.payload.data[key] = answer;
    // Not when it arrived: something may have been saved since it was asked for.
    freshness.loaded(key, asked);
  }
  catch {
    // It stays marked as out of date and loads again when its page is opened.
  }
}
