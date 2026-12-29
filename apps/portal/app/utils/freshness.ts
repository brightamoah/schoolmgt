/** Data older than this is loaded again in the background when it is shown. */
export const FRESH_FOR_MS = 60_000;

/** Requests that save something without changing what any list or page shows. */
const NOT_A_CHANGE = /^\/api\/(?:drafts|_auth)(?:\/|$)/;

/** Whether a request changes data, so what was loaded before it may be out of date. */
export function changesData(method: string, pathname: string): boolean {
  return !["GET", "HEAD"].includes(method.toUpperCase())
    && pathname.startsWith("/api/")
    && !NOT_A_CHANGE.test(pathname);
}

/**
 * Remembers when each piece of data was asked for and when something was last saved. Together they
 * tell whether cached data can still be trusted.
 */
export function createFreshness(now: () => number = Date.now) {
  const loadedAt = new Map<string, number>();
  let changedAt = 0;

  /** Loaded before the last change: it may show what was there before saving. */
  function outdated(key: string): boolean {
    const loaded = loadedAt.get(key);
    return loaded !== undefined && loaded < changedAt;
  }

  return {
    /** A request for `key` starts now, or its data came with the page. */
    loaded: (key: string, at: number = now()) => void loadedAt.set(key, at),
    known: (key: string) => loadedAt.has(key),
    changed: () => {
      // Always later than anything loaded until now, also within the same millisecond.
      changedAt = Math.max(now(), ...loadedAt.values()) + 1;
    },
    outdated,
    stale: (key: string) => outdated(key) || now() - (loadedAt.get(key) ?? 0) > FRESH_FOR_MS,
    outdatedKeys: () => [
      ...loadedAt.keys(),
    ].filter(outdated),
  };
}

/** Shared by the whole app in the browser. The server keeps nothing between requests. */
export const freshness = createFreshness();
