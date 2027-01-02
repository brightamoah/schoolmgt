<script lang="ts" setup>
import type { AssessmentSetup } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "assessment.manage",
});

const { t } = useI18n();
const { current, loading: schoolLoading } = useCurrentInstitution();
const institutionId = computed<string | undefined>(() => current.value?.id);

const { data, status, error, refresh } = useCachedFetch<{ data: AssessmentSetup }>("/api/assessment/setup", {
  key: () => `assessment-setup-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
useWhenSchoolKnown(institutionId, [refresh]);

const loading = computed<boolean>(() =>
  schoolLoading.value || ((status.value === "pending" || (Boolean(institutionId.value) && status.value === "idle")) && !data.value));
</script>

<template>
  <div class="space-y-6">
    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('assessment.loadError')"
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

      <AssessmentReportDesignForm
        v-else-if="data"
        key="form"
        :institution="current"
        :design="data.data.report_design"
        @saved="data = { data: { ...data.data, report_design: $event } }"
      />
    </div>
  </div>
</template>
