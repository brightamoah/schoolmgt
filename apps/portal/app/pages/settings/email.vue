<script lang="ts" setup>
import type { MailSettingsResponse } from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "admin"],
});

const { t } = useI18n();

const { data, status, error, refresh } = useFetch<MailSettingsResponse>("/api/admin/mail-settings", {
  method: "GET",
  key: "mail-settings",
  lazy: true,
  getCachedData: getCachedFetchData,
});

const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const settings = computed(() => data.value?.data ?? null);
</script>

<template>
  <div
    v-auto-animate
    class="space-y-12"
  >
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="5"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('admin.mail.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <template v-else-if="settings">
      <section
        key="server"
        class="space-y-4"
      >
        <UPageCard
          :title="t('admin.mail.serverTitle')"
          :description="settings.configured ? t('admin.mail.descriptionTenant') : t('admin.mail.descriptionDefault')"
          variant="naked"
          orientation="horizontal"
        >
          <UBadge
            :label="settings.configured ? t('admin.mail.tenantBadge') : t('admin.mail.defaultBadge')"
            :color="settings.configured ? 'success' : 'neutral'"
            variant="subtle"
            class="w-fit lg:ms-auto"
          />
        </UPageCard>

        <UPageCard
          variant="subtle"
          :ui="{ container: 'p-5 sm:p-6' }"
        >
          <AdminMailSettingsForm
            :initial="settings"
            @saved="refresh"
          />
        </UPageCard>
      </section>

      <section
        v-if="settings.senders"
        key="senders"
        class="space-y-4"
      >
        <UPageCard
          :title="t('admin.mail.sendersTitle')"
          :description="t('admin.mail.sendersDescription')"
          variant="naked"
        />

        <UPageCard
          variant="subtle"
          :ui="{ container: 'p-5 sm:p-6' }"
        >
          <AdminMailSendersForm
            :initial="settings.senders"
            :main-email="settings.from_email"
            :main-reply-to="settings.reply_to"
            @saved="refresh"
          />
        </UPageCard>
      </section>

      <section
        key="test"
        class="space-y-4"
      >
        <UPageCard
          :title="t('admin.mail.testTitle')"
          :description="t('admin.mail.testDescription')"
          variant="naked"
        />

        <UPageCard
          variant="subtle"
          :ui="{ container: 'p-5 sm:p-6' }"
        >
          <AdminMailTestForm :default-email="settings.from_email" />
        </UPageCard>
      </section>

      <section
        key="sent"
        class="space-y-4"
      >
        <UPageCard
          :title="t('admin.mail.sent.title')"
          :description="t('admin.mail.sent.description')"
          variant="naked"
        />

        <AdminSentMail />
      </section>
    </template>
  </div>
</template>
