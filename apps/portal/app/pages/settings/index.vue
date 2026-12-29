<script lang="ts" setup>
import type { AccountProfileResponse } from "@athena/contracts";

const { t } = useI18n();

const { data, status, error, refresh } = useCachedFetch<AccountProfileResponse>("/api/account/profile", {
  key: "account-profile",
});

const loading = computed<boolean>(() => (status.value === "pending" || status.value === "idle") && !data.value);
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
