<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  EducationLevel,
  FeeAudience,
  FeeStructure,
  Institution,
} from "@athena/contracts";
import type { DropdownMenuItem, SelectMenuItem, TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const confirm = useConfirm();
const { run } = useApiAction();
const money = useMoney(() => institution.currency);

const canManage = computed<boolean>(() => can("finance.manage"));

const { data: yearData } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const { data: levelData } = useFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  method: "GET",
  key: () => `academic-levels-${institution.id}`,
  query: { institution_id: institution.id },
  lazy: true,
  getCachedData: getCachedFetchData,
});

const years = computed<AcademicYear[]>(() => yearData.value?.data ?? []);
const openYears = computed<AcademicYear[]>(() => years.value.filter(year => year.status !== "closed"));
const levels = computed<EducationLevel[]>(() => levelData.value?.data ?? []);
const pickedYear = ref<string>();
const yearId = computed<string | undefined>({
  get: () => pickedYear.value ?? (years.value.find(year => year.status === "active") ?? years.value[0])?.id,
  set: (value) => {
    pickedYear.value = value;
  },
});
const yearItems = computed<SelectMenuItem[]>(() => years.value.map(year => ({ label: year.name, value: year.id })));

const { data, status, error, refresh } = useFetch<{ data: FeeStructure[] }>("/api/fees/structures", {
  method: "GET",
  key: () => `fees-structures-${institution.id}-${yearId.value ?? "all"}`,
  query: { institution_id: institution.id, academic_year_id: yearId },
  lazy: true,
  getCachedData: getCachedFetchData,
});
const structures = computed<FeeStructure[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() =>
  (status.value === "pending" || status.value === "idle") && !data.value);

const formOpen = ref<boolean>(false);
const editing = ref<FeeStructure | null>(null);
const copying = ref<boolean>(false);

function openForm(structure: FeeStructure | null, copy = false) {
  editing.value = structure;
  copying.value = copy;
  formOpen.value = true;
}

const detailsOpen = ref<boolean>(false);
const viewedId = ref<string | null>(null);
const viewed = computed<FeeStructure | null>(() =>
  structures.value.find(item => item.id === viewedId.value) ?? null);

function openDetails(_event: Event, row: { original: FeeStructure }) {
  viewedId.value = row.original.id;
  detailsOpen.value = true;
}

function levelNames(structure: FeeStructure): string {
  return structure.level_ids.length === 0
    ? t("fees.structures.allLevels")
    : levels.value.filter(level => structure.level_ids.includes(level.id)).map(level => level.name).join(", ");
}

function sumByAudience(structure: FeeStructure, audiences: FeeAudience[]): number {
  return structure.lines
    .filter(line => audiences.includes(line.audience))
    .reduce((total, line) => total + line.amount_minor, 0);
}

function totalAmount(structure: FeeStructure): number {
  return sumByAudience(structure, ["all", "day", "boarding"]);
}

function formatTotal(structure: FeeStructure): string {
  if (!structure.lines.some(line => line.audience !== "all")) {
    return money(totalAmount(structure));
  }
  const day = sumByAudience(structure, ["all", "day"]);
  const boarding = sumByAudience(structure, ["all", "boarding"]);
  if (day === boarding) return money(day);
  return `${money(Math.min(day, boarding))} – ${money(Math.max(day, boarding))}`;
}

const issueOpen = ref<boolean>(false);
const issuing = ref<FeeStructure | null>(null);
function issue(structure: FeeStructure) {
  issuing.value = structure;
  issueOpen.value = true;
}

async function remove(structure: FeeStructure) {
  const ok = await confirm({
    type: "delete",
    title: t("fees.structures.deleteTitle"),
    description: t("fees.structures.deleteDescription", { name: structure.name }),
    confirmLabel: t("common.delete"),
  });
  if (!ok) return;
  const result = await run(() => $fetch(`/api/fees/structures/${structure.id}`, {
    method: "DELETE",
    query: { institution_id: institution.id },
  }));
  if (result) {
    if (viewedId.value === structure.id) detailsOpen.value = false;
    await refresh();
  }
}

function actions(structure: FeeStructure): DropdownMenuItem[][] {
  if (!canManage.value) return [];
  return [
    [
      {
        label: t("fees.issue.action"),
        icon: "i-lucide-send",
        onSelect: () => issue(structure),
      },
    ],
    [
      {
        label: t("common.edit"),
        icon: "i-lucide-pencil",
        disabled: structure.invoice_count > 0,
        onSelect: () => openForm(structure),
      },
      {
        label: t("fees.structures.copy"),
        icon: "i-lucide-copy",
        onSelect: () => openForm(structure, true),
      },
    ],
    [
      {
        label: t("common.delete"),
        icon: "i-lucide-trash-2",
        color: "error",
        disabled: structure.invoice_count > 0,
        onSelect: () => void remove(structure),
      },
    ],
  ];
}

const columns = computed<TableColumn<FeeStructure>[]>(() => [
  {
    accessorKey: "name",
    header: createSortableHeader(t("common.name"), UButton, { size: "sm" }),
    meta: {
      class: { th: "w-[36%]", td: "" },
    },
  },
  {
    id: "total",
    // What one learner pays at most, like the amounts on screen; not day and boarding fees added up.
    accessorFn: row => Math.max(sumByAudience(row, ["all", "day"]), sumByAudience(row, ["all", "boarding"])),
    header: createSortableHeader(t("fees.total"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "due_on",
    header: createSortableHeader(t("fees.due"), UButton, { size: "sm" }),
  },
  {
    accessorKey: "invoice_count",
    header: createSortableHeader(t("fees.tabs.invoices"), UButton, { size: "sm" }),
  },
  ...(canManage.value
    ? [
        createActionsColumn<FeeStructure>(t("common.more"), row => actions(row)),
      ]
    : []),
]);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <USelectMenu
        v-model="yearId"
        :items="yearItems"
        value-key="value"
        icon="i-lucide-calendar-range"
        :aria-label="t('fees.structures.year')"
        class="w-full sm:w-56"
      />

      <UButton
        v-if="canManage"
        :label="t('fees.structures.create')"
        icon="i-lucide-plus"
        :disabled="openYears.length === 0"
        @click="openForm(null)"
      />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('fees.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="years.length === 0 && yearData"
        key="no-year"
        icon="i-lucide-calendar-range"
        :title="t('fees.structures.noYear.title')"
        :description="t('fees.structures.noYear.description')"
        :actions="can('academics.manage')
          ? [{ label: t('fees.structures.noYear.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]
          : []"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="structures.length === 0"
        key="empty"
        icon="i-lucide-wallet"
        :title="t('fees.structures.empty.title')"
        :description="t('fees.structures.empty.description')"
        class="surface py-16"
      />

      <AppDataTable
        v-else
        key="table"
        :data="structures"
        :columns="columns"
        @select="openDetails"
      >
        <template #mobile-card="{ row }">
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-highlighted">
                  {{ row.original.name }}
                </p>

                <p class="truncate text-xs text-muted">
                  {{ row.original.period_name ?? t("fees.structures.wholeYear") }} · {{ levelNames(row.original) }}
                </p>
              </div>

              <div class="flex shrink-0 items-center gap-1">
                <span class="text-sm font-semibold tabular-nums text-highlighted">
                  {{ formatTotal(row.original) }}
                </span>

                <UDropdownMenu
                  v-if="canManage"
                  :items="actions(row.original)"
                  arrow
                  size="sm"
                  :content="{ align: 'end' }"
                >
                  <UButton
                    icon="i-lucide-ellipsis-vertical"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    :aria-label="t('common.more')"
                    class="-me-1.5"
                    @click.stop
                  />
                </UDropdownMenu>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span class="tabular-nums">
                {{ t("fees.dueOn", { date: formatDay(row.original.due_on, locale) }) }}
              </span>

              <UBadge
                :label="t('fees.structures.issued', { count: row.original.invoice_count })"
                :color="row.original.invoice_count > 0 ? 'primary' : 'neutral'"
                variant="subtle"
                size="sm"
              />
            </div>
          </div>
        </template>

        <template #name-cell="{ row }">
          <div class="min-w-0">
            <p class="truncate font-medium text-highlighted">
              {{ row.original.name }}
            </p>

            <p class="truncate text-xs text-muted">
              {{ row.original.period_name ?? t("fees.structures.wholeYear") }} · {{ levelNames(row.original) }}
            </p>
          </div>
        </template>

        <template #total-cell="{ row }">
          <span class="font-medium tabular-nums text-highlighted">
            {{ formatTotal(row.original) }}
          </span>
        </template>

        <template #due_on-cell="{ row }">
          <span class="tabular-nums text-default">
            {{ formatDay(row.original.due_on, locale) }}
          </span>
        </template>

        <template #invoice_count-cell="{ row }">
          <UBadge
            :label="t('fees.structures.issued', { count: row.original.invoice_count })"
            :color="row.original.invoice_count > 0 ? 'primary' : 'neutral'"
            variant="subtle"
            size="sm"
          />
        </template>
      </AppDataTable>
    </div>

    <FeesStructureDetails
      v-if="viewed"
      :key="viewed.id"
      v-model:open="detailsOpen"
      :structure="viewed"
      :institution="institution"
      :levels="levelNames(viewed)"
      :can-manage="canManage"
      @issue="issue(viewed)"
      @edit="openForm(viewed)"
      @copy="openForm(viewed, true)"
      @remove="void remove(viewed)"
    />

    <FeesIssueForm
      v-if="issuing"
      v-model:open="issueOpen"
      :institution="institution"
      :structure="issuing"
      @saved="refresh()"
    />

    <FeesStructureForm
      v-model:open="formOpen"
      :institution="institution"
      :years="openYears"
      :levels="levels"
      :structure="editing"
      :copy="copying"
      @saved="refresh()"
    />
  </div>
</template>
