<script lang="ts" setup>
import type { LearnerAttendance } from "@athena/contracts";

const { learnerId, institutionId } = defineProps<{
  learnerId: string;
  institutionId: string;
}>();

const { t } = useI18n();

const { data, status, error, refresh } = useCachedFetch<{ data: LearnerAttendance }>(
  () => `/api/learners/${learnerId}/attendance`,
  {
    key: () => `learner-attendance-${learnerId}`,
    query: { institution_id: institutionId },
  },
);

const summary = computed<LearnerAttendance | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => status.value === "pending" && !summary.value);
</script>

<template>
  <div v-auto-animate>
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="3"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('attendance.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AttendanceLearnerDetails
      v-else-if="summary"
      key="summary"
      :summary="summary"
    />
  </div>
</template>
