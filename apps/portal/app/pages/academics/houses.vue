<script lang="ts" setup>
import type { House, HouseListResponse } from "@athena/contracts";
import type { DropdownMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "learners.view",
});

const { t } = useI18n();
const optimistic = useOptimistic();
const { current } = useCurrentInstitution();
const { can } = usePermissions();
const confirm = useConfirm();

const canManage = computed<boolean>(() => can("learners.manage"));
const formOpen = ref<boolean>(false);
const editing = ref<House | null>(null);

const boardingOffered = computed<boolean>(() =>
  current.value?.boarding === "boarding" || current.value?.boarding === "day_and_boarding");

const { data, status, error, refresh } = useFetch<HouseListResponse>("/api/learners/houses", {
  method: "GET",
  key: () => `learner-houses-${current.value?.id}`,
  query: {
    institution_id: computed(() => current.value?.id),
  },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const houses = computed<House[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const columns = computed<TableColumn<House>[]>(() => [
  {
    accessorKey: "name",
    header: createSortableHeader(t("common.name"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "learner_count",
    header: createSortableHeader(t("learners.houses.columns.learners"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "is_active",
    header: createSortableHeader(t("common.status"), UButton, { size: "sm" }),
  },
  createActionsColumn(t("common.more"), row => canManage.value
    ? actions(row)
    : []),
]);

function openForm(house: House | null) {
  editing.value = house;
  formOpen.value = true;
}

/** People who can only look keep a plain table. */
const onSelect = computed(() => canManage.value
  ? (_event: Event, row: { original: House }) => openForm(row.original)
  : undefined);

async function remove(house: House) {
  const confirmed = await confirm({
    type: "delete",
    title: t("learners.houses.deleteConfirm.title", { name: house.name }),
    description: t("learners.houses.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  await optimistic(
    data,
    shown => ({
      ...shown,
      data: shown.data.filter(item => item.id !== house.id),
    }),
    () => $fetch(`/api/learners/houses/${house.id}`, { method: "DELETE" }),
    refresh,
  );
}

function actions(house: House): DropdownMenuItem[][] {
  return [
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        onSelect: () => openForm(house),
      },
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => remove(house),
      },
    ],
  ];
}
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('learners.houses.title')"
      :description="boardingOffered ? t('learners.houses.descriptionBoarding') : t('learners.houses.description')"
      variant="naked"
      orientation="horizontal"
    >
      <div class="flex flex-wrap gap-2 lg:ms-auto">
        <SetupImportButton list="houses" />

        <UButton
          v-if="canManage && houses.length > 0"
          :label="t('learners.houses.add')"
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
        v-else-if="houses.length === 0"
        key="empty"
        icon="i-lucide-flag"
        :title="t('learners.houses.empty.title')"
        :description="t('learners.houses.empty.description')"
        :actions="canManage ? [{ label: t('learners.houses.add'), icon: 'i-lucide-plus', onClick: () => openForm(null) }] : []"
        class="surface py-14"
      />

      <AppDataTable
        v-else
        key="table"
        :data="houses"
        :columns="columns"
        :on-select="onSelect"
      >
        <template #name-cell="{ row }">
          <p class="font-medium text-highlighted">
            {{ row.original.name }}
          </p>

          <p class="text-xs text-muted">
            {{ row.original.code }}
          </p>
        </template>

        <template #learner_count-cell="{ row }">
          <span class="tabular-nums">{{ row.original.learner_count }}</span>
        </template>

        <template #is_active-cell="{ row }">
          <UBadge
            :label="row.original.is_active ? t('learners.houses.active') : t('learners.houses.inactive')"
            :color="row.original.is_active ? 'success' : 'neutral'"
            variant="subtle"
            size="sm"
          />
        </template>
      </AppDataTable>
    </div>

    <LearnersHouseForm
      v-if="canManage && current"
      v-model:open="formOpen"
      :institution-id="current.id"
      :house="editing"
      :codes="houses.map(item => item.code)"
      @saved="refresh()"
    />
  </div>
</template>
