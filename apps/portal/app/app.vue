<script lang="ts" setup>
useI18nSeo();

const { t } = useI18n();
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
});

useSeoMeta({
  title: () => title.value ?? "",
  description: () => description.value ?? t("app.tagline"),
});
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator color="var(--ui-primary)" />

    <NuxtRouteAnnouncer />

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
