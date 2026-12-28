<script lang="ts" setup>
import type { ConsoleEvent, ConsoleEventListResponse } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";

definePageMeta({
  layout: "console",
  middleware: "console",
  consoleOwner: true,
  pageTitle: "console.activity.title",
  pageDescription: "console.activity.description",
});

const { t, locale } = useI18n();

const PAGE_SIZE = 50;
const page = ref<number>(1);
const { data, status, error, refresh } = useFetch<ConsoleEventListResponse>("/api/platform/events", {
  method: "GET",
  key: () => `console-events-${page.value}`,
  query: computed(() => ({ page: page.value, page_size: PAGE_SIZE })),
  lazy: true,
});
const events = computed<ConsoleEvent[]>(() => data.value?.data ?? []);

const columns = computed<TableColumn<ConsoleEvent>[]>(() => [
  {
    accessorKey: "action",
    header: t("audit.columns.what"),
    cell: ({ row }) => t(`console.actions.${row.original.action}`),
  },
  {
    accessorKey: "subject",
    header: t("console.activity.about"),
    cell: ({ row }) => row.original.subject ?? "–",
  },
  {
    accessorKey: "operator_name",
    header: t("audit.columns.who"),
    cell: ({ row }) => row.original.operator_name ?? "–",
  },
  {
    accessorKey: "created_at",
    header: t("audit.columns.when"),
    cell: ({ row }) => formatDateTime(row.original.created_at, locale.value),
  },
  {
    accessorKey: "ip",
    header: t("audit.columns.address"),
    cell: ({ row }) => row.original.ip ?? "–",
  },
]);
</script>

<template>
  <div>
    <AppLoadError
      v-if="error"
      :title="t('console.activity.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="status === 'pending' && !data"
      :rows="6"
    />

    <AppDataTable
      v-else
      v-model:page="page"
      :data="events"
      :columns="columns"
      :loading="status === 'pending'"
      :total="data?.meta.total ?? 0"
      :page-size="PAGE_SIZE"
    />
  </div>
</template>
