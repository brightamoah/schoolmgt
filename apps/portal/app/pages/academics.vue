<script lang="ts" setup>
definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "academics.view",
  pageTitle: "academics.title",
  pageDescription: "academics.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { academicsLinks } = usePortalNavigation();
const { current, loading, error, refresh } = useCurrentInstitution();
const { can } = usePermissions();
const route = useRoute();

/** Houses belong to learner records, so that tab follows the learner permissions. */
const canManageTab = computed<boolean>(() =>
  can(route.meta.permission === "learners.view"
    ? "learners.manage"
    : "academics.manage"));
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <AppPageTabs
        :items="academicsLinks"
        :label="t('academics.title')"
      />

      <AcademicsSchoolSwitcher />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="3"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="!current"
        key="no-school"
        icon="i-lucide-school"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        :actions="can('settings.manage')
          ? [{ label: t('academics.noSchool.action'), to: localePath('/settings/schools'), icon: 'i-lucide-plus' }]
          : []"
        class="surface py-16"
      />

      <div
        v-else
        key="content"
        class="space-y-6"
      >
        <UAlert
          v-if="!canManageTab"
          color="neutral"
          variant="subtle"
          icon="i-lucide-eye"
          :title="t('academics.readOnly')"
        />

        <NuxtPage :key="current.id" />
      </div>
    </div>
  </div>
</template>
