<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  EducationLevel,
  FeeStructure,
  Institution,
  IssueFeesResult,
} from "@athena/contracts";
import type { DropdownMenuItem, SelectMenuItem } from "@nuxt/ui";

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

function levelNames(structure: FeeStructure): string {
  return structure.level_ids.length === 0
    ? t("fees.structures.allLevels")
    : levels.value.filter(level => structure.level_ids.includes(level.id)).map(level => level.name).join(", ");
}

/** Counts first, so nobody bills a whole school by accident. */
async function issue(structure: FeeStructure) {
  const url = `/api/fees/structures/${structure.id}/issue`;
  const preview = await run(() => $fetch<{ data: IssueFeesResult }>(url, {
    method: "POST",
    body: { institution_id: institution.id, dry_run: true },
  }));
  if (!preview) return;
  const { issued, already_billed: billed, total_minor: total } = preview.data;
  const ok = await confirm({
    type: issued === 0
      ? "info"
      : "warning",
    icon: "i-lucide-receipt-text",
    title: issued === 0
      ? t("fees.issue.nobodyTitle")
      : t("fees.issue.title", { count: issued }),
    description: issued === 0
      ? t("fees.issue.nobody", { billed })
      : t("fees.issue.description", {
          name: structure.name,
          total: money(total),
          billed,
        }),
    confirmLabel: issued === 0
      ? t("common.close")
      : t("fees.issue.confirm"),
    action: issued === 0
      ? undefined
      : () => run(() => $fetch(url, {
          method: "POST",
          body: { institution_id: institution.id, dry_run: false },
        })),
  });
  if (ok && issued > 0) await refresh();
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
  if (result) await refresh();
}

function actions(structure: FeeStructure): DropdownMenuItem[][] {
  return [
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

      <UEmpty
        v-else-if="years.length === 0 && yearData"
        key="no-year"
        variant="naked"
        :title="t('fees.structures.noYear.title')"
        :description="t('fees.structures.noYear.description')"
        :actions="can('academics.manage')
          ? [{ label: t('fees.structures.noYear.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]
          : []"
        class="surface py-16"
      />

      <UEmpty
        v-else-if="structures.length === 0"
        key="empty"
        variant="naked"
        :title="t('fees.structures.empty.title')"
        :description="t('fees.structures.empty.description')"
        class="surface py-16"
      />

      <ul
        v-else
        key="list"
        v-auto-animate
        class="grid gap-4 lg:grid-cols-2"
      >
        <li
          v-for="structure in structures"
          :key="structure.id"
          class="surface flex flex-col gap-4 p-5"
        >
          <header class="flex items-start justify-between gap-3">
            <div class="min-w-0 space-y-1">
              <h3 class="font-semibold text-highlighted">
                {{ structure.name }}
              </h3>

              <p class="text-sm text-muted">
                {{ structure.period_name ?? t("fees.structures.wholeYear") }} · {{ levelNames(structure) }}
              </p>

              <p class="text-sm text-muted">
                {{ t("fees.dueOn", { date: formatDay(structure.due_on, locale) }) }}
              </p>
            </div>

            <UDropdownMenu
              v-if="canManage"
              :items="actions(structure)"
            >
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('common.more')"
              />
            </UDropdownMenu>
          </header>

          <dl class="flex-1 divide-y divide-default border-y border-default text-sm">
            <div
              v-for="(line, index) in structure.lines"
              :key="index"
              class="flex justify-between gap-4 py-2"
            >
              <dt class="text-default">
                {{ line.description }}
                <span
                  v-if="line.audience !== 'all'"
                  class="text-muted"
                >· {{ t(`fees.audiences.${line.audience}`) }}</span>
              </dt>

              <dd class="tabular-nums text-highlighted">
                {{ money(line.amount_minor) }}
              </dd>
            </div>
          </dl>

          <footer class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-muted">
              {{ t("fees.structures.issued", { count: structure.invoice_count }) }}
            </p>

            <UButton
              v-if="canManage"
              :label="t('fees.issue.action')"
              icon="i-lucide-send"
              variant="soft"
              size="sm"
              @click="issue(structure)"
            />
          </footer>
        </li>
      </ul>
    </div>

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
