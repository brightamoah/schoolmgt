<script lang="ts" setup>
definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "people.view",
  pageTitle: "people.title",
  pageDescription: "people.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const { peopleLinks } = usePortalNavigation();
</script>

<template>
  <div class="space-y-8">
    <AppPageTabs
      :items="peopleLinks"
      :label="t('people.title')"
    />

    <NuxtPage />
  </div>
</template>
