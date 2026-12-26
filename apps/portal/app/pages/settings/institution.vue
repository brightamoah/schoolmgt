<script lang="ts" setup>
import type { TenantSettingsResponse } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "admin"],
});

const { t } = useI18n();

const { data, status, error, refresh } = useFetch<TenantSettingsResponse>("/api/admin/institution", {
  method: "GET",
  key: "institution-settings",
  lazy: true,
  getCachedData: getCachedFetchData,
});

const loading = computed<boolean>(() => status.value === "pending" && !data.value);
</script>

<template>
  <div
    v-auto-animate
    class="space-y-6"
  >
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="4"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('settings.institution.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsInstitutionForm
      v-else-if="data"
      key="form"
      :settings="data.data"
      @saved="refresh"
    />
  </div>
</template>
