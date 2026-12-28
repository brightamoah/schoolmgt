<script lang="ts" setup>
definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "academics.view",
  pageTitle: "schedule.title",
  pageDescription: "schedule.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { scheduleLinks } = usePortalNavigation();
const { current, loading, error, refresh } = useCurrentInstitution();
const { can } = usePermissions();
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <AppPageTabs
        :items="scheduleLinks"
        :label="t('schedule.title')"
      />

      <AcademicsSchoolSwitcher />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="5"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('schedule.loadError')"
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
      >
        <NuxtPage
          :key="current.id"
          :institution="current"
        />
      </div>
    </div>
  </div>
</template>
