import type { ThemePrimaryColor } from "./tenants";

/**
 * OKLCH of each Nuxt UI / Tailwind 500 shade a school can pick (Athena's own `brand` excluded:
 * a school colour should map to a named palette). Used to suggest the palette closest to a
 * school's real colour.
 */
export const THEME_PRIMARY_OKLCH: Readonly<Record<Exclude<ThemePrimaryColor, "brand">, readonly [number, number, number]>> = {
  emerald: [0.696, 0.17, 162.48],
  green: [0.723, 0.219, 149.579],
  teal: [0.704, 0.14, 182.503],
  cyan: [0.715, 0.143, 215.221],
  sky: [0.685, 0.169, 237.323],
  blue: [0.623, 0.214, 259.815],
  indigo: [0.585, 0.233, 277.117],
  violet: [0.606, 0.25, 292.717],
  purple: [0.627, 0.265, 303.9],
  fuchsia: [0.667, 0.295, 322.15],
  pink: [0.656, 0.241, 354.308],
  rose: [0.645, 0.246, 16.439],
  red: [0.637, 0.237, 25.331],
  orange: [0.705, 0.213, 47.604],
  amber: [0.769, 0.188, 70.08],
  yellow: [0.795, 0.184, 86.047],
  lime: [0.768, 0.233, 130.85],
};

/** Below this chroma a colour is grey, black or white and has no meaningful hue. */
export const MIN_MATCH_CHROMA = 0.035;

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

function toLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045
    ? value / 12.92
    : ((value + 0.055) / 1.055) ** 2.4;
}

/** `#rgb` / `#rrggbb` to OKLCH (lightness 0–1, chroma, hue in degrees); null for invalid input. */
export function hexToOklch(hex: string): [number, number, number] | null {
  const match = HEX.exec(hex.trim());
  if (!match) return null;
  const digits = match[1]!.length === 3
    ? [...match[1]!].map(digit => digit + digit).join("")
    : match[1]!;
  const [r, g, b] = [0, 2, 4].map(start => toLinear(Number.parseInt(digits.slice(start, start + 2), 16))) as [number, number, number];

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const chroma = Math.sqrt(a * a + bAxis * bAxis);
  const hue = (Math.atan2(bAxis, a) * 180 / Math.PI + 360) % 360;
  return [lightness, chroma, hue];
}

function hueDistance(a: number, b: number): number {
  const difference = Math.abs(a - b) % 360;
  return difference > 180
    ? 360 - difference
    : difference;
}

/**
 * The Nuxt UI palette closest in hue to a school colour. Schools' colours are often much darker
 * or lighter than a 500 shade (navy, maroon, gold), so lightness is ignored: Nuxt UI derives the
 * whole 50–950 scale from the palette. Returns null for invalid input or a colour without hue.
 */
export function nearestThemeColor(hex: string): Exclude<ThemePrimaryColor, "brand"> | null {
  const colour = hexToOklch(hex);
  if (!colour || colour[1] < MIN_MATCH_CHROMA) return null;

  let best: Exclude<ThemePrimaryColor, "brand"> | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [name, [, , hue]] of Object.entries(THEME_PRIMARY_OKLCH) as [Exclude<ThemePrimaryColor, "brand">, readonly [number, number, number]][]) {
    const distance = hueDistance(colour[2], hue);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  }
  return best;
}
