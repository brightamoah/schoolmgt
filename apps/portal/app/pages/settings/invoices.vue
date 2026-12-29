<script lang="ts" setup>
import type { InvoiceDesign, Numbering } from "@athena/contracts";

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
const {
  data: numbering,
  error: numberingError,
  refresh: refreshNumbering,
} = useFetch<{ data: Numbering }>("/api/fees/numbering", {
  method: "GET",
  key: () => `numbering-${institutionId.value}`,
  query: { institution_id: institutionId },
  lazy: true,
  immediate: Boolean(institutionId.value),
  getCachedData: getCachedFetchData,
});
useWhenSchoolKnown(institutionId, [refresh, refreshNumbering]);

function reload() {
  void refresh();
  void refreshNumbering();
}

const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value) || (Boolean(current.value) && !numbering.value && !numberingError.value));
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
        v-else-if="error || numberingError"
        key="error"
        :title="t('settings.invoices.loadError')"
        :error="error ?? numberingError"
        @retry="reload"
      />

      <AppEmpty
        v-else-if="!current"
        key="no-school"
        icon="i-lucide-school"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        class="surface py-16"
      />

      <div
        v-else-if="data && numbering"
        key="form"
        class="space-y-12"
      >
        <FeesNumberingForm
          :key="current.id"
          :institution="current"
          :numbering="numbering.data"
          @saved="numbering = { data: $event }"
        />

        <FeesDesignForm
          :institution="current"
          :design="data.data"
          :number-format="numbering.data.invoice"
          @saved="data = { data: $event }"
        />
      </div>
    </div>
  </div>
</template>
