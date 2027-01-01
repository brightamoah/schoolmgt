import type { ThemeNeutralColor, ThemePrimaryColor } from "@athena/contracts";

export interface ThemeSwatch<T extends string = string> {
  value: T;
  swatch: string;
}

export type RadiusPreset = "sharp" | "balanced" | "soft" | "rounded";

export interface RadiusOption {
  value: RadiusPreset;
  rem: string;
}

/**
 * School primary brand palette aligned with Nuxt UI (`appConfig.ui.colors.primary`).
 * Swatch preview values match Athena's `brand` scale and Tailwind CSS v4 500-shade tokens.
 */
export const SCHOOL_PRIMARY_COLORS: readonly ThemeSwatch<ThemePrimaryColor>[] = [
  { value: "brand", swatch: "oklch(0.565 0.09 161)" },
  { value: "emerald", swatch: "oklch(0.696 0.17 162.48)" },
  { value: "green", swatch: "oklch(0.723 0.219 149.579)" },
  { value: "teal", swatch: "oklch(0.704 0.14 182.503)" },
  { value: "cyan", swatch: "oklch(0.715 0.143 215.221)" },
  { value: "sky", swatch: "oklch(0.685 0.169 237.323)" },
  { value: "blue", swatch: "oklch(0.623 0.214 259.815)" },
  { value: "indigo", swatch: "oklch(0.585 0.233 277.117)" },
  { value: "violet", swatch: "oklch(0.606 0.25 292.717)" },
  { value: "purple", swatch: "oklch(0.627 0.265 303.9)" },
  { value: "fuchsia", swatch: "oklch(0.667 0.295 322.15)" },
  { value: "pink", swatch: "oklch(0.656 0.241 354.308)" },
  { value: "rose", swatch: "oklch(0.645 0.246 16.439)" },
  { value: "red", swatch: "oklch(0.637 0.237 25.331)" },
  { value: "orange", swatch: "oklch(0.705 0.213 47.604)" },
  { value: "amber", swatch: "oklch(0.769 0.188 70.08)" },
  { value: "yellow", swatch: "oklch(0.795 0.184 86.047)" },
  { value: "lime", swatch: "oklch(0.768 0.233 130.85)" },
];

export const SCHOOL_NEUTRAL_COLORS: readonly ThemeSwatch<ThemeNeutralColor>[] = [
  { value: "zinc", swatch: "oklch(0.552 0.016 285.938)" },
  { value: "slate", swatch: "oklch(0.554 0.046 257.417)" },
  { value: "stone", swatch: "oklch(0.553 0.013 58.071)" },
  { value: "gray", swatch: "oklch(0.551 0.027 264.364)" },
  { value: "neutral", swatch: "oklch(0.556 0 0)" },
  { value: "mauve", swatch: "oklch(0.542 0.034 322.5)" },
  { value: "mist", swatch: "oklch(0.56 0.021 213.5)" },
  { value: "taupe", swatch: "oklch(0.547 0.021 43.1)" },
  { value: "olive", swatch: "oklch(0.58 0.031 107.3)" },
];

export const RADIUS_OPTIONS: readonly RadiusOption[] = [
  { value: "sharp", rem: "0.125rem" },
  { value: "balanced", rem: "0.375rem" },
  { value: "soft", rem: "0.625rem" },
  { value: "rounded", rem: "0.875rem" },
];

export function primarySwatch(color: ThemePrimaryColor): string {
  return SCHOOL_PRIMARY_COLORS.find(item => item.value === color)?.swatch ?? SCHOOL_PRIMARY_COLORS[0]!.swatch;
}

export function neutralSwatch(color: ThemeNeutralColor): string {
  return SCHOOL_NEUTRAL_COLORS.find(item => item.value === color)?.swatch ?? SCHOOL_NEUTRAL_COLORS[0]!.swatch;
}

export function useSchoolTheme() {
  const appConfig = useAppConfig();

  const primaryCookie = useCookie<ThemePrimaryColor>("athena_theme_primary", {
    default: () => "brand",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  const neutralCookie = useCookie<ThemeNeutralColor>("athena_theme_neutral", {
    default: () => "zinc",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  const radius = useCookie<RadiusPreset>("athena_radius", {
    default: () => "balanced",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  const radiusRem = computed<string>(() => {
    const preset = RADIUS_OPTIONS.find(option => option.value === radius.value) ?? RADIUS_OPTIONS[1]!;
    return preset.rem;
  });

  const radiusCss = computed<string>(() => `:root { --ui-radius: ${radiusRem.value}; }`);

  function applyColors(primary: ThemePrimaryColor, neutral: ThemeNeutralColor) {
    appConfig.ui.colors.primary = primary;
    appConfig.ui.colors.neutral = neutral;
  }

  function applyRadius(value: string) {
    if (import.meta.client) {
      document.documentElement.style.setProperty("--ui-radius", value);
    }
  }

  function syncTenantTheme(primary: ThemePrimaryColor, neutral: ThemeNeutralColor) {
    primaryCookie.value = primary;
    neutralCookie.value = neutral;
    applyColors(primary, neutral);
  }

  function initTheme() {
    applyColors(primaryCookie.value ?? "brand", neutralCookie.value ?? "zinc");
    useHead({
      style: [
        {
          id: "athena-radius-pref",
          innerHTML: radiusCss,
        },
      ],
    });
    watch(radiusRem, value => applyRadius(value), { immediate: true });
  }

  return {
    primaryCookie,
    neutralCookie,
    radius,
    applyColors,
    applyRadius,
    syncTenantTheme,
    initTheme,
  };
}
