/**
 * User-facing message for a failed `$fetch`. Known API error codes (the response `statusMessage`)
 * map to `apiErrors.<CODE>` in the locale files so the text follows the active language; anything
 * else falls back to the caller's localised message.
 */
export function messageFromError(error: unknown, fallback: string): string {
  const { $i18n } = useNuxtApp();
  const data = error && typeof error === "object" && "data" in error
    ? (error as { data?: { statusMessage?: unknown } }).data
    : undefined;
  const code = typeof data?.statusMessage === "string"
    ? data.statusMessage
    : undefined;

  if (code && /^[A-Z_]+$/.test(code) && $i18n.te(`apiErrors.${code}`)) {
    return $i18n.t(`apiErrors.${code}`);
  }

  return fallback;
}
