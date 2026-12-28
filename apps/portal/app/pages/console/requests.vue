<script lang="ts" setup>
import type { SchoolRequest, SchoolRequestListResponse, SchoolRequestStatus } from "@athena/contracts";
import type { TableColumn, TabsItem } from "@nuxt/ui";

definePageMeta({
  layout: "console",
  middleware: "console",
  pageTitle: "console.requests.title",
  pageDescription: "console.requests.description",
});

const { t, locale } = useI18n();

const shown = ref<SchoolRequestStatus>("pending");
const statuses = computed<TabsItem[]>(() => (["pending", "approved", "declined"] as const).map(value => ({
  label: t(`console.requests.statuses.${value}`),
  value,
})));

const {
  data,
  rows: requests,
  total,
  error,
  refresh,
  loading,
  updating,
  page,
  sorting,
  header,
} = usePagedList<SchoolRequestListResponse>("/api/platform/requests", {
  name: "console-requests",
  filters: () => ({ status: shown.value }),
  id: request => request.id,
});

const selected = ref<SchoolRequest | null>(null);
const detailsOpen = ref<boolean>(false);
function show(request: SchoolRequest) {
  selected.value = request;
  detailsOpen.value = true;
}

const columns = computed<TableColumn<SchoolRequest>[]>(() => [
  {
    accessorKey: "name",
    header: header(t("platform.schools.columns.school")),
  },
  {
    accessorKey: "admin_name",
    header: t("platform.schools.form.administrator"),
  },
  {
    accessorKey: "admin_email",
    header: t("common.email"),
  },
  {
    accessorKey: "created_at",
    header: header(t("console.requests.sent")),
    cell: ({ row }) => formatDate(row.original.created_at, locale.value),
  },
]);
</script>

<template>
  <div class="space-y-5">
    <UTabs
      v-model="shown"
      :items="statuses"
      :content="false"
      variant="link"
      :aria-label="t('common.status')"
    />

    <AppLoadError
      v-if="error"
      :title="t('console.requests.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="loading"
      :rows="4"
    />

    <AppDataTable
      v-else
      v-model:page="page"
      v-model:sorting="sorting"
      :data="requests"
      :columns="columns"
      :loading="updating"
      :total="total"
      loaded
      :page-size="LIST_PAGE"
      @select="(_: Event, row: { original: SchoolRequest }) => show(row.original)"
    >
      <template #empty>
        <AppEmpty
          icon="i-lucide-inbox"
          :title="t(`console.requests.empty.${shown}`)"
        />
      </template>
    </AppDataTable>

    <ConsoleRequestDetails
      v-if="selected && data"
      :key="selected.id"
      v-model:open="detailsOpen"
      :request="selected"
      :host-suffix="data.host_suffix"
      @decided="refresh()"
    />
  </div>
</template>
