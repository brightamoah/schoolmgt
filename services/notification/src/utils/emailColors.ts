import type { ThemePrimaryColor } from "@athena/contracts";

export interface EmailColors {
  button: string;
  buttonText: string;
  link: string;
}

const WHITE = "#ffffff";
const INK = "#1f2328";

/** White text on the button; the same shade reads well as a link on white. */
function solid(color: string): EmailColors {
  return { button: color, buttonText: WHITE, link: color };
}

/** Light colours keep their look with dark button text, and need a darker shade for links. */
function light(color: string, link: string): EmailColors {
  return { button: color, buttonText: INK, link };
}

/**
 * Each school colour in hex, because email apps support neither CSS variables nor `oklch()`.
 * Taken from the `brand` scale in the portal's `main.css` and the Tailwind CSS v4 palette: the lightest
 * shade from 500 on that keeps text readable (WCAG AA, 4.5:1), which `emailColors.test.ts` checks.
 */
export const emailColors: Record<ThemePrimaryColor, EmailColors> = {
  brand: solid("#2c6c50"),
  emerald: solid("#007a55"),
  green: solid("#008236"),
  teal: solid("#00786f"),
  cyan: solid("#007595"),
  sky: solid("#0069a8"),
  blue: solid("#155dfc"),
  indigo: solid("#615fff"),
  violet: solid("#7f22fe"),
  purple: solid("#9810fa"),
  fuchsia: solid("#c800de"),
  pink: solid("#e60076"),
  rose: solid("#ec003f"),
  red: solid("#e7000b"),
  orange: solid("#ca3500"),
  amber: light("#fe9a00", "#bb4d00"),
  yellow: light("#f0b100", "#a65f00"),
  lime: light("#7ccf00", "#497d00"),
};
