<script lang="ts" setup>
import type { Numbering } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "admin"],
  everySchool: false,
});

const { t } = useI18n();
const { current, loading: schoolLoading } = useCurrentInstitution();
const { can } = usePermissions();
const institutionId = computed<string | undefined>(() => current.value?.id);

const { data, status, error, refresh } = useCachedFetch<{ data: Numbering }>("/api/admin/numbering", {
  key: () => `school-numbering-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: Boolean(institutionId.value),
});
useWhenSchoolKnown(institutionId, [refresh]);

const loading = computed<boolean>(() => schoolLoading.value || (status.value === "pending" && !data.value));
</script>

<template>
  <div class="space-y-6">
    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="5"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('settings.numbering.loadError')"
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

      <SettingsNumberingForm
        v-else-if="data"
        :key="current.id"
        :institution="current"
        :numbering="data.data"
        @saved="data = { data: $event }"
      />
    </div>

    <SettingsUnusedReceipts
      v-if="current && can('finance.view')"
      :key="current.id"
      :institution-id="current.id"
    />
  </div>
</template>
