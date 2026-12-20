<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  pageTitle: "auth.signup.title",
  pageDescription: "auth.signup.lead",
});

const { t } = useI18n();
const { tenant, failed, name: tenantName, selfSignupEnabled: signupEnabled } = useTenant();

const loading = computed<boolean>(() => !tenant.value && !failed.value);
</script>

<template>
  <UAlert
    v-if="failed"
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    :title="t('auth.signup.unavailable')"
  />

  <div
    v-else-if="loading"
    class="space-y-4"
  >
    <USkeleton class="h-10 w-full" />

    <USkeleton
      v-for="field in 4"
      :key="field"
      class="h-10 w-full"
    />

    <USkeleton class="h-10 w-36" />
  </div>

  <AuthSignupForm
    v-else
    :tenant-name="tenantName"
    :signup-enabled="signupEnabled"
  />
</template>
