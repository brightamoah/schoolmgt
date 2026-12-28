<script lang="ts" setup>
import type { InvoiceDesign } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "finance.manage",
});

const { t } = useI18n();
const { current, loading: schoolLoading } = useCurrentInstitution();
const institutionId = computed<string | undefined>(() => current.value?.id);

const { data, status, error, refresh } = useFetch<{ data: InvoiceDesign }>("/api/fees/invoice-design", {
  method: "GET",
  key: () => `invoice-design-${institutionId.value}`,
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
        :title="t('settings.invoices.loadError')"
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

      <FeesDesignForm
        v-else-if="data"
        key="form"
        :institution="current"
        :design="data.data"
        @saved="data = { data: $event }"
      />
    </div>
  </div>
</template>
