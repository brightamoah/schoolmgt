import type { MaybeRefOrGetter } from "vue";

export type GreetingPeriod = "morning" | "afternoon" | "evening";

export interface UseGreetingsOptions {
  /** Person's name (usually first name) for personalized greetings. */
  name?: MaybeRefOrGetter<string | null | undefined>;
  /** IANA time zone (defaults to UTC when omitted) so SSR and client agree on the hour. */
  timeZone?: MaybeRefOrGetter<string | null | undefined>;
}

const IMAGE_BY_PERIOD: Record<GreetingPeriod, { light: string; dark: string }> = {
  morning: {
    light: "/svgs/light/sunnyCloud.svg",
    dark: "/svgs/dark/sunnyCloud.svg",
  },
  afternoon: {
    light: "/svgs/light/sunny.svg",
    dark: "/svgs/dark/sunny.svg",
  },
  evening: {
    light: "/svgs/light/moon.svg",
    dark: "/svgs/dark/moon.svg",
  },
};

export function useGreetings(options: UseGreetingsOptions = {}) {
  const { t } = useI18n();
  const drawnAt = useRenderTime();

  const currentHour = computed<number>(() => {
    const timeZone = toValue(options.timeZone) || "UTC";
    try {
      return Number(new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        hourCycle: "h23",
        timeZone,
      }).format(drawnAt));
    }
    catch {
      return new Date(drawnAt).getUTCHours();
    }
  });

  const period = computed<GreetingPeriod>(() => {
    if (currentHour.value < 12) return "morning";
    if (currentHour.value < 18) return "afternoon";
    return "evening";
  });

  const greeting = computed<string>(() => {
    const name = toValue(options.name)?.trim();
    if (name) {
      return t(`admin.dashboard.greeting.${period.value}`, { name });
    }
    return t(`admin.dashboard.greeting.plain.${period.value}`);
  });

  const imageAlt = computed<string>(() =>
    t(`admin.dashboard.greeting.imageAlt.${period.value}`),
  );

  const dayNightImageUrlLight = computed<string>(() => IMAGE_BY_PERIOD[period.value].light);
  const dayNightImageUrlDark = computed<string>(() => IMAGE_BY_PERIOD[period.value].dark);

  return {
    period,
    greeting,
    imageAlt,
    dayNightImageUrlLight,
    dayNightImageUrlDark,
  };
}
