<script lang="ts" setup>
import type { MailSettingsResponse, MailSettingsView } from "@athena/contracts";

definePageMeta({
  middleware: "auth",
  pageTitle: "admin.mail.title",
  pageWidth: "lg",
});

const { t } = useI18n();

const { data, status, error, refresh } = useFetch<MailSettingsResponse>(
  "/api/admin/mail-settings",
  { lazy: true },
);

const loading = computed<boolean>(
  () => status.value === "pending" || status.value === "idle",
);

const settings = computed<MailSettingsView | null>(() => data.value?.data ?? null);

const description = computed<string>(() =>
  settings.value?.configured
    ? t("admin.mail.descriptionTenant")
    : t("admin.mail.descriptionDefault"),
);

const sourceLabel = computed<string>(() =>
  settings.value?.configured
    ? t("admin.mail.tenantBadge")
    : t("admin.mail.defaultBadge"),
);
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="loading"
      class="space-y-4"
    >
      <USkeleton class="h-5 w-48" />

      <USkeleton
        v-for="field in 5"
        :key="field"
        class="h-10 w-full"
      />

      <USkeleton class="h-10 w-48" />
    </div>

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      :title="t('admin.mail.loadError')"
    />

    <template v-else-if="settings">
      <div class="flex flex-wrap items-center gap-3">
        <p class="text-muted">
          {{ description }}
        </p>

        <UBadge
          :label="sourceLabel"
          :color="settings.configured ? 'success' : 'neutral'"
          variant="subtle"
        />
      </div>

      <AdminMailSettingsForm
        :initial="settings"
        @saved="refresh"
      />

      <USeparator />

      <section class="space-y-3">
        <h2 class="text-lg font-semibold text-highlighted">
          {{ t("admin.mail.testTitle") }}
        </h2>

        <p class="text-sm text-muted">
          {{ t("admin.mail.testDescription") }}
        </p>

        <AdminMailTestForm :default-email="settings.from_email" />
      </section>
    </template>

    <UButton
      :label="t('common.backToDashboard')"
      to="/admin/dashboard"
      variant="ghost"
      class="px-0"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
