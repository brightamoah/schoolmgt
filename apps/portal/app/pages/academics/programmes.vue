<script lang="ts" setup>
import type { CatalogStatus, Programme } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

const { t } = useI18n();
const optimistic = useOptimistic();
const { current } = useCurrentInstitution();
const { can } = usePermissions();
const confirm = useConfirm();

const canManage = computed<boolean>(() => can("academics.manage"));
const formOpen = ref<boolean>(false);
const editing = ref<Programme | null>(null);

const STATUS_COLOR: Record<CatalogStatus, BadgeProps["color"]> = {
  draft: "warning",
  active: "success",
  archived: "neutral",
};

const { data, status, error, refresh } = useFetch<{ data: Programme[] }>("/api/academics/programmes", {
  method: "GET",
  key: () => `academic-programmes-${current.value?.id}`,
  query: {
    institution_id: computed(() => current.value?.id),
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const programmes = computed<Programme[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const columns = computed<TableColumn<Programme>[]>(() => [
  {
    accessorKey: "name",
    header: createSortableHeader(t("common.name"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "award",
    header: createSortableHeader(t("academics.programmes.columns.award"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "duration_periods",
    header: createSortableHeader(t("academics.programmes.columns.duration"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "credits_required",
    header: createSortableHeader(t("academics.programmes.columns.credits"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "status",
    header: createSortableHeader(t("common.status"), UButton, { size: "sm" }),
  },
  createActionsColumn(t("common.more"), row => canManage.value
    ? actions(row)
    : []),
]);

function openForm(programme: Programme | null) {
  editing.value = programme;
  formOpen.value = true;
}

/** People who can only look keep a plain table. */
const onSelect = computed(() => canManage.value
  ? (_event: Event, row: { original: Programme }) => openForm(row.original)
  : undefined);

async function remove(programme: Programme) {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.programmes.deleteConfirm.title", { name: programme.name }),
    description: t("academics.programmes.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== programme.id),
    }),
    () => $fetch(`/api/academics/programmes/${programme.id}`, { method: "DELETE" }),
    refresh,
  );
}

function actions(programme: Programme): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => openForm(programme),
      },
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => remove(programme),
      },
    ],
  ];
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('academics.programmes.title')"
      :description="t('academics.programmes.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <SetupImportButton list="programmes" />

        <UButton
          v-if="canManage && programmes.length > 0"
          :label="t('academics.programmes.add')"
          icon="i-lucide-plus"
          @click="openForm(null)"
        />
      </div>
    </UPageCard>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="3"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="programmes.length === 0"
        key="empty"
        icon="i-lucide-graduation-cap"
        :title="t('academics.programmes.empty.title')"
        :description="t('academics.programmes.empty.description')"
        :actions="canManage ? [{ label: t('academics.programmes.add'), icon: 'i-lucide-plus', onClick: () => openForm(null) }] : []"
        class="surface py-14"
      />

      <AppDataTable
        v-else
        key="table"
        :data="programmes"
        :columns="columns"
        :on-select="onSelect"
      >
        <template #name-cell="{ row }">
          <div class="min-w-0">
            <p class="font-medium text-highlighted">
              {{ row.original.name }}
            </p>

            <p class="text-xs text-muted">
              {{ row.original.code }}
            </p>
          </div>
        </template>

        <template #award-cell="{ row }">
          {{ row.original.award ?? "—" }}
        </template>

        <template #duration_periods-cell="{ row }">
          {{ row.original.duration_periods ? t("academics.programmes.duration", { count: row.original.duration_periods }) : "—" }}
        </template>

        <template #credits_required-cell="{ row }">
          <span class="tabular-nums">{{ row.original.credits_required ?? "—" }}</span>
        </template>

        <template #status-cell="{ row }">
          <UBadge
            :label="t(`academics.catalogStatus.${row.original.status}`)"
            :color="STATUS_COLOR[row.original.status]"
            variant="subtle"
            size="sm"
          />
        </template>
      </AppDataTable>
    </div>

    <AcademicsProgrammeForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution-id="current.id"
      :programme="editing"
      :codes="programmes.map(item => item.code)"
      :awards="programmes.map(item => item.award)"
      @saved="refresh()"
    />
  </div>
</template>
