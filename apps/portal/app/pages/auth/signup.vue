<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  middleware: "guest",
  pageTitle: "auth.signup.title",
  pageDescription: "auth.signup.lead",
  pageTransition: { name: "auth-swap", mode: "out-in" },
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
    <div class="grid grid-cols-2 gap-3">
      <USkeleton class="h-14 rounded-lg" />

      <USkeleton class="h-14 rounded-lg" />
    </div>

    <USkeleton
      v-for="field in 3"
      :key="field"
      class="h-10 w-full"
    />

    <USkeleton class="h-10 w-full" />
  </div>

  <AuthSignupForm
    v-else
    :tenant-name="tenantName"
    :signup-enabled="signupEnabled"
  />
</template>
