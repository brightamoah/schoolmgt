import type { AvatarProps, SelectMenuItem } from "@nuxt/ui";

/**
 * Colour used when there is no id to derive one from.
 */
export const MISSING_ID_AVATAR_COLOR = "hsl(210, 70%, 42%)";

/** WCAG AA for the initials, which are nearly white in both colour modes. */
const MIN_CONTRAST = 4.5;

/** Contrast of white on an HSL colour. */
export function contrastWithWhite(hue: number, saturation: number, lightness: number): number {
  const s = saturation / 100;
  const l = lightness / 100;
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return value <= 0.04045
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 1.05 / (0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4) + 0.05);
}

/**
 * Deterministic avatar colour for a user id (FNV-1a hash over the normalized id).
 *
 *  - the id is trimmed and lower-case);
 *  - the hash is an UNSIGNED 32-bit value (`>>`)ore;
 *  - the hue is truncated to a whole  number;
 *  - yellow, green and cyan are darkened until white initials can be read on them.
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
  let lightness = 45 + ((unsignedHash >>> 17) % 15);
  // A little above the limit, because the initials are not pure white.
  while (lightness > 15 && contrastWithWhite(hue, saturation, lightness) < MIN_CONTRAST + 0.3) lightness -= 1;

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

/** A person's avatar for a select menu, menu or `UUser`: their photo, or initials on their own colour. */
export function personAvatar(id: string, name: string, src?: string): AvatarProps {
  return {
    // A plain image: @nuxt/image would fetch a photo itself, without this person's session.
    as: { img: "img" },
    ...(src
      ? { src }
      : {}),
    text: generateInitials(name),
    alt: name,
    style: {
      backgroundColor: generateColor(id),
    },
    ui: {
      fallback: "text-ink-highlighted",
    },
  };
}

/** Where a learner's photo is, for people allowed to see it. */
export function learnerPhotoUrl(learnerId: string, version: string | null | undefined, family = false): string | undefined {
  return version
    ? `/api/${family ? "family/learners" : "learners"}/${learnerId}/photo?v=${version}`
    : undefined;
}

/** The avatar of the chosen entry, which a select menu does not show by itself. */
export function chosenAvatar(items: SelectMenuItem[], value: string | undefined): AvatarProps | undefined {
  for (const item of items) {
    if (item && typeof item === "object" && "value" in item && item["value"] === value) return item.avatar;
  }
  return undefined;
}
