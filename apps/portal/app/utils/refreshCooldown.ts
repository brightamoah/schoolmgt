export const REFRESH_COOLDOWN_MS = 2 * 60 * 1000;

/** Pages refreshed recently, as page path → when it may be refreshed again (epoch ms). */
export type RefreshTimes = Record<string, number>;

/** Milliseconds left. Never more than the cooldown, even if the device's clock was changed. */
export function refreshRemaining(times: RefreshTimes, path: string, now: number): number {
  return Math.min(Math.max(0, (times[path] ?? 0) - now), REFRESH_COOLDOWN_MS);
}

/** Starts the cooldown of one page and drops finished ones, so the cookie stays small. */
export function startRefreshCooldown(times: RefreshTimes, path: string, now: number): RefreshTimes {
  const running = Object.entries(times)
    .filter(([key, until]) => key !== path && until > now)
    .slice(-19);
  return {
    ...Object.fromEntries(running),
    [path]: now + REFRESH_COOLDOWN_MS,
  };
}

/** 95 000 → "1:35". */
export function formatCountdown(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
