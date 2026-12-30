<script lang="ts" setup>
import { en_gb, es, fr } from "@nuxt/ui/locale";

useI18nSeo();

const { t, locale } = useI18n();
/** Also decides the order in date fields: British English is day first. */
const uiLocale = computed(() => ({ en: en_gb, fr, es })[locale.value]);
const { title, description } = useAppPageMeta();
const { tenant } = useTenant();
const { initTheme, syncTenantTheme } = useSchoolTheme();

initTheme();

watch(tenant, (value) => {
  if (value) {
    syncTenantTheme(value.primary_color, value.neutral_color);
  }
}, { immediate: true });

useHead({
  titleTemplate: (pageTitle?: string) =>
    pageTitle
      ? `${pageTitle} · ${t("app.name")}`
      : `${t("app.name")} · ${t("app.tagline")}`,
  // The installed app has the school's name, so only a school's address offers it.
  link: () => (tenant.value
    ? [
        { rel: "manifest", href: "/api/tenant/manifest" },
      ]
    : []),
});

useSeoMeta({
  title: () => title.value ?? "",
  description: () => description.value ?? t("app.tagline"),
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
