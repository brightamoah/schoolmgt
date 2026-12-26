/**
 * Colour used when there is no id to derive one from.
 */
export const MISSING_ID_AVATAR_COLOR = "hsl(210, 70%, 50%)";

/**
 * Deterministic avatar colour for a user id (FNV-1a hash over the normalized id).
 *
 *  - the id is trimmed and lower-case);
 *  - the hash is an UNSIGNED 32-bit value (`>>`)ore;
 *  - the hue is truncated to a whole  number.
 */
export function generateColor(
  id: string | number | null | undefined,
): string {
  const seed = String(id ?? "").trim().toLowerCase();

  if (!seed) return MISSING_ID_AVATAR_COLOR;

  // FNV-1a 32-bit hash
  let hash = 2166136261;

  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const unsignedHash = hash >>> 0;

  // Extract different portions of the hash.
  const hue = unsignedHash % 360;
  const saturation = 65 + ((unsignedHash >>> 9) % 20);
  const lightness = 45 + ((unsignedHash >>> 17) % 15);

  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

const METADATA_TAG_PATTERN = /\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g;

export function computeUserInitials(fullName?: string | null): string {
  if (!fullName?.trim()) return "??";

  const cleaned = fullName
    .replace(METADATA_TAG_PATTERN, " ")
    .trim();

  if (!cleaned) return "??";

  const ignoredWords = new Set([
    "mr",
    "mrs",
    "ms",
    "miss",
    "dr",
    "prof",
    "jr",
    "sr",
    "ii",
    "iii",
    "iv",
  ]);

  const words = cleaned
    .split(/[\s.\-_/,;]+/)
    .map(
      word => word.replace(
        /[^\p{L}\p{M}\p{N}]/gu,
        "",
      ).trim(),
    )
    .filter(word => word && !ignoredWords.has(word.toLowerCase()));

  if (words.length === 0) return "??";

  if (words.length === 1) {
    return Array.from(words[0] ?? "")
      .slice(0, 2)
      .join("")
      .toLocaleUpperCase();
  }

  const first = Array.from(words[0] ?? "")[0] ?? "";
  const last = Array.from(words[words.length - 1] ?? "")[0] ?? "";

  return `${first}${last}`.toLocaleUpperCase();
}

export function generateInitials(name: string | undefined): string {
  if (!name) return "AU";
  const initials = computeUserInitials(name);
  return initials === "??"
    ? "AU"
    : initials;
}
