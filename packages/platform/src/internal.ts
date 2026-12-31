/** Header every internal service-to-service call must carry. */
export const INTERNAL_TOKEN_HEADER = "x-athena-internal-token";

/** Forwarded client metadata. Only trusted on authenticated internal calls. */
export const CLIENT_IP_HEADER = "x-athena-client-ip";
export const CLIENT_USER_AGENT_HEADER = "x-athena-client-user-agent";

/**
 * The schools the signed-in person may work with: `all`, or ids separated by commas (empty: none). The portal
 * sets it on every call; the services limit the database to these schools.
 */
export const SCHOOL_SCOPE_HEADER = "x-athena-schools";

export function formatSchoolScope(schools: readonly string[] | null): string {
  return schools
    ? schools.join(",")
    : "all";
}

/** `null` means every school. A call without the header comes from another service or a job, for no person. */
export function parseSchoolScope(header: string | null): string[] | null {
  if (header === null || header === "all") return null;
  return header.split(",").map(id => id.trim()).filter(Boolean);
}

/** Minimum length for the shared internal service token. */
export const INTERNAL_TOKEN_MIN_LENGTH = 32;

const encoder = new TextEncoder();

/**
 * Constant-time string comparison. The loop always runs over the longer input so the timing does
 * not reveal how many leading characters matched or the expected length.
 */
export function timingSafeEqual(left: string, right: string): boolean {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;

  for (let index = 0; index < length; index += 1) {
    diff |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }

  return diff === 0;
}

/** True when the presented internal token matches the configured one. */
export function isValidInternalToken(
  presented: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!presented || !expected || expected.length < INTERNAL_TOKEN_MIN_LENGTH) return false;
  return timingSafeEqual(presented, expected);
}
