<script lang="ts" setup>
import type { AttendanceSettings } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "attendance.manage",
});

const { t } = useI18n();
const { current, loading: schoolLoading } = useCurrentInstitution();
const institutionId = computed<string | undefined>(() => current.value?.id);

const { data, status, error, refresh } = useFetch<{ data: AttendanceSettings }>("/api/attendance/settings", {
  method: "GET",
  key: () => `attendance-settings-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  immediate: Boolean(institutionId.value),
  getCachedData: getCachedFetchData,
});
useWhenSchoolKnown(institutionId, [refresh]);

const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value));
</script>

<template>
  <div class="space-y-6">
    <div class="flex justify-end">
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
        class="surface py-16"
      />

      <AttendanceSettingsForm
        v-else-if="data"
        key="form"
        :institution="current"
        :settings="data.data"
      />
    </div>
  </div>
</template>
