<script lang="ts" setup>
import type { AccountProfileResponse } from "@athena/contracts";

const { t } = useI18n();

const { data, status, error, refresh } = useFetch<AccountProfileResponse>("/api/account/profile", {
  method: "GET",
  key: "account-profile",
  lazy: true,
  getCachedData: getCachedFetchData,
});

const loading = computed<boolean>(() => status.value === "pending" || status.value === "idle");
</script>

<template>
  <div
    v-auto-animate
    class="space-y-6"
  >
    <SettingsSkeleton
      v-if="loading && !data"
      key="loading"
      :rows="4"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('settings.profile.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsProfileForm
      v-else-if="data"
      key="form"
      :profile="data.data"
      @saved="refresh"
    />
  </div>
</template>
