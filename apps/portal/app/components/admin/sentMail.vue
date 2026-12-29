<script lang="ts" setup>
import type { MailMessage, MailMessageListResponse, MailMessageStatus } from "@athena/contracts";
import type { BadgeProps, SelectMenuItem, TableColumn } from "@nuxt/ui";
import { mailMessageStatusSchema } from "@athena/contracts";

const { t, locale } = useI18n();
const { run, pending } = useApiAction();

const PAGE_SIZE = 20;
const ALL = "all";

const looks: Record<MailMessageStatus, BadgeProps["color"]> = {
  queued: "neutral",
  sending: "info",
  sent: "success",
  failed: "error",
};

const chosen = ref<MailMessageStatus | typeof ALL>(ALL);
const page = ref<number>(1);
watch(chosen, () => {
  page.value = 1;
});

const { data, status, error, refresh } = useCachedFetch<MailMessageListResponse>("/api/admin/mail-messages", {
  key: () => `mail-messages-${chosen.value}-${page.value}`,
  query: computed(() => ({
    status: chosen.value === ALL
      ? undefined
      : chosen.value,
    page: page.value,
    page_size: PAGE_SIZE,
  })),
  keepWithin: () => chosen.value,
  // The queue sends emails while nobody saves anything here.
  live: true,
});
const messages = computed<MailMessage[]>(() => data.value?.data ?? []);

const statusItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("admin.mail.sent.allStatuses"),
    value: ALL,
  },
  ...mailMessageStatusSchema.options.map(value => ({
    label: t(`admin.mail.sent.statuses.${value}`),
    value,
  })),
]);

const columns = computed<TableColumn<MailMessage>[]>(() => [
  {
    accessorKey: "subject",
    header: t("admin.mail.sent.email"),
  },
  {
    accessorKey: "status",
    header: t("admin.mail.sent.status"),
  },
  {
    accessorKey: "created_at",
    header: t("admin.mail.sent.when"),
  },
]);

const shown = ref<MailMessage | null>(null);
const open = ref<boolean>(false);
function show(message: MailMessage) {
  shown.value = message;
  open.value = true;
}
const facts = computed(() => shown.value
  ? [
      {
        label: t("admin.mail.sent.to"),
        value: shown.value.recipient,
      },
      {
        label: t("admin.mail.sent.when"),
        value: formatDateTime(shown.value.created_at, locale.value),
      },
      ...(shown.value.sent_at
        ? [
            {
              label: t("admin.mail.sent.sentAt"),
              value: formatDateTime(shown.value.sent_at, locale.value),
            },
          ]
        : []),
      ...(shown.value.last_error
        ? [
            {
              label: t("admin.mail.sent.tries"),
              value: String(shown.value.attempts),
            },
            {
              label: t("admin.mail.sent.reason"),
              value: shown.value.last_error,
            },
          ]
        : []),
    ]
  : []);

async function retry() {
  const message = shown.value;
  if (!message) return;
  const result = await run(() => $fetch(`/api/admin/mail-messages/${message.id}/retry`, { method: "POST" }));
  if (!result) return;
  open.value = false;
  await refresh();
}
</script>

<template>
  <div class="space-y-4">
    <USelectMenu
      v-model="chosen"
      :items="statusItems"
      value-key="value"
      :aria-label="t('admin.mail.sent.status')"
      class="w-full sm:w-56"
    />

    <AppLoadError
      v-if="error"
      :title="t('admin.mail.sent.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="!data"
      :rows="5"
    />

    <AppDataTable
      v-else
      v-model:page="page"
      :data="messages"
      :columns="columns"
      :loading="status === 'pending'"
      :total="data.meta.total"
      :page-size="PAGE_SIZE"
      @select="(_: Event, row: { original: MailMessage }) => show(row.original)"
    >
      <template #empty>
        <AppEmpty
          icon="i-lucide-mails"
          :title="chosen === ALL ? t('admin.mail.sent.empty') : t('admin.mail.sent.noMatch')"
          :description="chosen === ALL ? t('admin.mail.sent.emptyHint') : undefined"
        />
      </template>

      <template #subject-cell="{ row }">
        <p class="max-w-80 truncate text-highlighted">
          {{ row.original.subject }}
        </p>

        <p class="max-w-80 truncate text-xs text-muted">
          {{ row.original.recipient }}
        </p>
      </template>

      <template #status-cell="{ row }">
        <UBadge
          :label="t(`admin.mail.sent.statuses.${row.original.status}`)"
          :color="looks[row.original.status]"
          variant="subtle"
        />
      </template>

      <template #created_at-cell="{ row }">
        <span class="whitespace-nowrap text-muted tabular-nums">{{ formatDateTime(row.original.created_at, locale) }}</span>
      </template>
    </AppDataTable>

    <USlideover
      v-model:open="open"
      :title="shown?.subject"
      :description="shown ? t(`admin.mail.sent.statuses.${shown.status}`) : ''"
    >
      <template #body>
        <dl class="space-y-5">
          <div
            v-for="fact in facts"
            :key="fact.label"
          >
            <dt class="text-sm text-muted">
              {{ fact.label }}
            </dt>

            <dd class="font-medium wrap-break-word text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>
      </template>

      <template
        v-if="shown?.can_retry"
        #footer
      >
        <UButton
          :label="t('admin.mail.sent.retry')"
          icon="i-lucide-send"
          :loading="pending"
          class="ms-auto"
          @click="retry"
        />
      </template>
    </USlideover>
  </div>
</template>
