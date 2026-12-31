<script lang="ts" setup>
import type { InvoiceDesign, Numbering } from "@athena/contracts";
import { DEFAULT_NUMBER_FORMATS } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "finance.manage",
});

const { t } = useI18n();
const { current, loading: schoolLoading } = useCurrentInstitution();
const institutionId = computed<string | undefined>(() => current.value?.id);

const { data, status, error, refresh } = useCachedFetch<{ data: InvoiceDesign }>("/api/fees/invoice-design", {
  key: () => `invoice-design-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
const { data: numbering, refresh: refreshNumbering } = useCachedFetch<{ data: Numbering }>("/api/admin/numbering", {
  key: () => `school-numbering-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
useWhenSchoolKnown(institutionId, [refresh, refreshNumbering]);

const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value));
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
        :number-format="numbering?.data.invoice ?? DEFAULT_NUMBER_FORMATS.invoice"
        :receipt-format="numbering?.data.receipt ?? DEFAULT_NUMBER_FORMATS.receipt"
        :admission-format="numbering?.data.admission ?? DEFAULT_NUMBER_FORMATS.admission"
        @saved="data = { data: $event }"
      />
    </div>
  </div>
</template>
