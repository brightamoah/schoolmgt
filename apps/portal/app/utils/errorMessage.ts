import { withServerToastSchema } from "@athena/contracts";

/**
 * User-facing message for a failed `$fetch`. Known API error codes (the response `statusText`)
 * map to `apiErrors.<CODE>` in the locale files so the text follows the active language; anything
 * else falls back to the caller's localised message.
 */
export function messageFromError(error: unknown, fallback: string): string {
  const { $i18n } = useNuxtApp();
  const data = error && typeof error === "object" && "data" in error
    ? (error as { data?: { statusText?: unknown; data?: unknown } }).data
    : undefined;
  const code = typeof data?.statusText === "string"
    ? data.statusText
    : undefined;

  if (code && /^[A-Z_]+$/.test(code) && $i18n.te(`apiErrors.${code}`)) {
    // The server's own wording also names the records and dates concerned.
    const answer = withServerToastSchema.safeParse(data?.data);
    return answer.success
      ? answer.data.toast.description
      : $i18n.t(`apiErrors.${code}`);
  }

  return fallback;
}
