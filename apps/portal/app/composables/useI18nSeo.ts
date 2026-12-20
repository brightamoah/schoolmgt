import type { AppLocale } from "@athena/contracts";

type AlternateLink = {
  rel: "alternate";
  hreflang: string;
  href: string;
};

function localeCode(entry: unknown): string | undefined {
  if (typeof entry === "string") {
    return entry;
  }

  if (entry && typeof entry === "object" && "code" in entry) {
    const code = (entry as { code?: unknown }).code;
    return typeof code === "string"
      ? code
      : undefined;
  }

  return undefined;
}

function localeLanguage(entry: unknown, fallback: string): string {
  if (entry && typeof entry === "object" && "language" in entry) {
    const language = (entry as { language?: unknown }).language;
    if (typeof language === "string" && language.length > 0) {
      return language;
    }
  }

  return fallback;
}

function absoluteUrl(origin: string, path: string): string {
  return new URL(path, origin).toString();
}

export function useI18nSeo() {
  const { locales, locale } = useI18n();
  const switchLocalePath = useSwitchLocalePath();
  const route = useRoute();
  const tenantBaseUrl = useTenantBaseUrl();

  const head = useLocaleHead({ seo: false });

  const origin = computed<string>(() => tenantBaseUrl.value);

  const entries = computed<unknown[]>(() => locales.value);
  const codes = computed<AppLocale[]>(() =>
    entries.value
      .map(localeCode)
      .filter((code): code is AppLocale => Boolean(code)),
  );

  const currentEntry = computed<unknown>(
    () => entries.value.find(entry => localeCode(entry) === locale.value),
  );

  const currentLanguage = computed<string>(() =>
    localeLanguage(currentEntry.value, locale.value),
  );

  const canonicalPath = computed<string>(
    () => switchLocalePath(locale.value) || route.fullPath,
  );

  const canonicalUrl = computed<string>(() =>
    absoluteUrl(origin.value, canonicalPath.value),
  );

  const alternateLinks = computed<AlternateLink[]>(() =>
    codes.value
      .map((code) => {
        const path = switchLocalePath(code);
        if (!path) {
          return null;
        }

        const entry = entries.value.find(item => localeCode(item) === code);
        return {
          rel: "alternate",
          hreflang: localeLanguage(entry, code),
          href: absoluteUrl(origin.value, path),
        };
      })
      .filter((link): link is AlternateLink => link !== null),
  );

  const alternateOgLocales = computed<string[]>(() =>
    codes.value
      .filter(code => code !== locale.value)
      .map((code) => {
        const entry = entries.value.find(item => localeCode(item) === code);
        return localeLanguage(entry, code).replace(/-/g, "_");
      }),
  );

  useHead(() => ({
    htmlAttrs: head.value.htmlAttrs,
    link: [
      { rel: "canonical", href: canonicalUrl.value },
      ...alternateLinks.value,
    ],
    meta: [
      { property: "og:url", content: canonicalUrl.value },
      {
        property: "og:locale",
        content: currentLanguage.value.replace(/-/g, "_"),
      },
      ...alternateOgLocales.value.map(locale => ({
        property: "og:locale:alternate",
        content: locale,
      })),
    ],
  }));
}
