<script lang="ts" setup>
import { en_gb, es, fr } from "@nuxt/ui/locale";

useI18nSeo();

const { t, locale } = useI18n();
/** Also decides the order in date fields: British English is day first. */
const uiLocale = computed(() => ({
  en: en_gb,
  fr,
  es,
})[locale.value]);

const { title, description } = useAppPageMeta();
const { tenant } = useTenant();
const { initTheme, syncTenantTheme } = useSchoolTheme();
const requestUrl = useRequestURL();

initTheme();

watch(tenant, (value) => {
  if (value) {
    syncTenantTheme(value.primary_color, value.neutral_color);
  }
}, { immediate: true });

const ogImageUrl = computed<string>(() => new URL("/og-image.png", requestUrl.origin).href);

useHead({
  titleTemplate: (pageTitle?: string) =>
    pageTitle
      ? `${pageTitle} · ${t("app.name")}`
      : `${t("app.name")} · ${t("app.tagline")}`,
  meta: [
    { name: "theme-color", content: "#ffffff", media: "(prefers-color-scheme: light)" },
    { name: "theme-color", content: "#121815", media: "(prefers-color-scheme: dark)" },
  ],
  link: () => [
    // Fallback `.ico` comes first with a concrete size so Chromium does not prefer it over the SVG icons below.
    { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
    {
      rel: "icon",
      type: "image/png",
      sizes: "32x32",
      href: "/icons/favicon-32x32.png",
      media: "(prefers-color-scheme: light)",
    },
    {
      rel: "icon",
      type: "image/png",
      sizes: "32x32",
      href: "/icons/favicon-dark-32x32.png",
      media: "(prefers-color-scheme: dark)",
    },
    {
      rel: "icon",
      type: "image/png",
      sizes: "16x16",
      href: "/icons/favicon-16x16.png",
      media: "(prefers-color-scheme: light)",
    },
    {
      rel: "icon",
      type: "image/png",
      sizes: "16x16",
      href: "/icons/favicon-dark-16x16.png",
      media: "(prefers-color-scheme: dark)",
    },
    // Adaptive SVGs last so modern browsers pick them and switch cleanly with the browser theme.
    {
      rel: "icon",
      type: "image/svg+xml",
      href: "/svgs/mark-light.svg",
      media: "(prefers-color-scheme: light)",
    },
    {
      rel: "icon",
      type: "image/svg+xml",
      href: "/svgs/mark-dark.svg",
      media: "(prefers-color-scheme: dark)",
    },
    { rel: "apple-touch-icon", sizes: "180x180", href: "/icons/apple-touch-icon.png" },
    // The installed app has the school's name, so only a school's address offers it.
    ...(tenant.value
      ? [
          { rel: "manifest" as const, href: "/api/tenant/manifest" },
        ]
      : []),
  ],
});

useSeoMeta({
  title: () => title.value ?? "",
  description: () => description.value ?? t("app.tagline"),
  ogSiteName: () => tenant.value?.name || t("app.name"),
  ogType: "website",
  ogTitle: () => (title.value
    ? `${title.value} · ${tenant.value?.name || t("app.name")}`
    : `${tenant.value?.name || t("app.name")} · ${t("app.tagline")}`),
  ogDescription: () => description.value ?? t("app.tagline"),
  ogImage: () => ogImageUrl.value,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: () => `${t("app.name")} — ${t("app.tagline")}`,
  twitterCard: "summary_large_image",
  twitterTitle: () => (title.value
    ? `${title.value} · ${tenant.value?.name || t("app.name")}`
    : `${tenant.value?.name || t("app.name")} · ${t("app.tagline")}`),
  twitterDescription: () => description.value ?? t("app.tagline"),
  twitterImage: () => ogImageUrl.value,
});
</script>

<template>
  <UApp :locale="uiLocale">
    <NuxtLoadingIndicator color="var(--ui-primary)" />

    <NuxtRouteAnnouncer />

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
