<script lang="ts" setup>
definePageMeta({
  layout: "dashboard",
  middleware: "auth",
  pageTitle: "settings.title",
  pageDescription: "settings.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const { settingsLinks } = usePortalNavigation();
</script>

<template>
  <div class="space-y-8">
    <AppPageTabs
      :items="settingsLinks"
      :label="t('settings.title')"
    />

    <NuxtPage />
  </div>
</template>
