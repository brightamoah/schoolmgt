<script lang="ts" setup>
definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: ["attendance.take", "attendance.view", "attendance.manage"],
  pageTitle: "attendance.title",
  pageDescription: "attendance.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { attendanceLinks } = usePortalNavigation();
const { current, loading, error, refresh } = useCurrentInstitution();
const { can } = usePermissions();
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <AppPageTabs
        :items="attendanceLinks"
        :label="t('attendance.title')"
      />

      <AcademicsSchoolSwitcher />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('attendance.loadError')"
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

      <NuxtPage
        v-else
        key="content"
        :institution="current"
      />
    </div>
  </div>
</template>
