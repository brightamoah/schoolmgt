<script lang="ts" setup>
import type { TableColumn } from "@nuxt/ui";
import type { SchoolRecords, SetupEntry, SetupKey, SetupState } from "~/utils/setupSheets";
import { defaultPeriodPlan } from "@athena/contracts";
import { entryKey } from "~/composables/useSetupImport";

/** Every row of a setup file by sheet: collapsible panels with row/column details only when needed. */
const { entries, records, learnerRows = [], fileName, single = false } = defineProps<{
  entries: SetupEntry[];
  records: SchoolRecords;
  /** Learners in the file, checked against the classes and houses it brings. */
  learnerRows?: SheetRow[];
  fileName: string;
  /** Only one list was imported. */
  single?: boolean;
}>();

const emit = defineEmits<{
  restart: [];
  saved: [institutionId: string];
  learners: [];
}>();

type SheetId = SetupKey | "learners";
interface RowIssue {
  column: string;
  message: string;
}
interface ReviewRow {
  key: string;
  row: number;
  name: string;
  state: SetupState | "saved" | "failed";
  issues: RowIssue[];
  notes: string[];
}

const { t } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { labels: learnerLabels } = useLearnerSheet();
const { saving, waiting, done, total, outcomes, confirmBreaks, save: saveSetup } = useSetupImport();

const invitePeople = ref<boolean>(true);
const onlyProblems = ref<boolean>(false);

function columnLabel(sheet: SetupKey, key: string | null): string {
  const column = setupSheets[sheet].columns.find(item => item.key === key);
  return column
    ? t(column.label)
    : "";
}

function setupRow(entry: SetupEntry): ReviewRow {
  const key = entryKey(entry);
  const outcome = outcomes.value.get(key);
  return {
    key,
    row: entry.row,
    name: entry.name,
    state: outcome === ""
      ? "saved"
      : outcome
        ? "failed"
        : entry.state,
    issues: outcome
      ? [
          { column: "", message: outcome },
        ]
      : entry.issues.map((issue) => {
          const column = columnLabel(entry.sheet, issue.column);
          return {
            column,
            message: t(`setup.issues.${issue.problem}`, { column }),
          };
        }),
    notes: [
      ...(entry.changes.length > 0
        ? [
            entry.changes.map(column => columnLabel(entry.sheet, column)).join(", "),
          ]
        : []),
      ...(entry.note
        ? [
            t(`setup.notes.${entry.note}`),
          ]
        : []),
    ],
  };
}

function learnerRow(row: SheetRow): ReviewRow {
  return {
    key: `learners:${row.row}`,
    row: row.row,
    name: row.name,
    state: row.issues.length > 0
      ? "blocked"
      : "new",
    issues: row.issues.map((issue) => {
      const column = learnerLabels.value[issue.column];
      return {
        column,
        message: t(`learners.import.issues.${issue.problem}`, {
          column,
          number: issue.column.replace(/\D/g, ""),
        }),
      };
    }),
    notes: [],
  };
}

const looks: Record<ReviewRow["state"], { icon: string; color: string }> = {
  new: { icon: "i-lucide-circle-plus", color: "text-success" },
  changed: { icon: "i-lucide-pencil", color: "text-info" },
  same: { icon: "i-lucide-equal", color: "text-muted" },
  blocked: { icon: "i-lucide-triangle-alert", color: "text-warning" },
  saved: { icon: "i-lucide-circle-check", color: "text-success" },
  failed: { icon: "i-lucide-circle-x", color: "text-error" },
};

const sheets = computed(() => [
  ...setupKeys.map(key => ({
    key: key as SheetId,
    value: key as SheetId,
    label: t(setupSheets[key].name),
    icon: setupSheets[key].icon,
    rows: entries.filter(entry => entry.sheet === key).map(setupRow),
  })),
  {
    key: "learners" as SheetId,
    value: "learners" as SheetId,
    label: t("nav.learners"),
    icon: "i-lucide-backpack",
    rows: learnerRows.map(learnerRow),
  },
].filter(sheet => sheet.rows.length > 0).map((sheet) => {
  const counts = Object.groupBy(sheet.rows, row => row.state);
  const problems = (counts.blocked?.length ?? 0) + (counts.failed?.length ?? 0);
  const sortedRows = problems > 0
    ? [...sheet.rows].sort((a, b) => Number(b.issues.length > 0) - Number(a.issues.length > 0) || a.row - b.row)
    : sheet.rows;
  return {
    ...sheet,
    problems,
    rows: sortedRows,
    counts: ([
      "saved",
      "new",
      "changed",
      "same",
      "blocked",
      "failed",
    ] as const)
      .flatMap(state => counts[state]
        ? [
            { state, count: counts[state].length, ...looks[state] },
          ]
        : []),
  };
}));

const visibleSheets = computed(() => (onlyProblems.value
  ? sheets.value.filter(item => item.problems > 0)
  : sheets.value));

const openSheets = ref<string[]>([]);
watch(
  () => sheets.value.filter(item => item.problems > 0).map(item => item.value).join(","),
  () => {
    const withProblems = sheets.value.filter(item => item.problems > 0).map(item => item.value);
    if (withProblems.length > 0) openSheets.value = withProblems;
  },
  { immediate: true },
);

const firstSheet = computed(() => sheets.value[0]);
const pending = computed<SetupEntry[]>(() => entries.filter(entry =>
  (entry.state === "new" || entry.state === "changed")
  && (invitePeople.value || entry.sheet !== "staff")
  && outcomes.value.get(entryKey(entry)) !== ""));
const invitations = computed<number>(() => entries.filter(entry => entry.sheet === "staff" && entry.state === "new" && outcomes.value.get(entryKey(entry)) !== "").length);
const needFixing = computed<number>(() => sheets.value.reduce((sum, item) => sum + item.problems, 0));
/** Nothing to save without the school itself. */
const schoolBlocked = computed<boolean>(() => !records.institution && !entries.some(entry => entry.sheet === "school" && entry.state === "new"));
const savedCount = computed<number>(() => [
  ...outcomes.value.values(),
].filter(reason => !reason).length);
const finished = computed<boolean>(() => !saving.value && pending.value.length === 0 && Boolean(records.institution));

const problemColumns = computed<TableColumn<ReviewRow>[]>(() => [
  {
    accessorKey: "row",
    header: t("learners.import.columns.row"),
    meta: {
      class: { th: "w-20", td: "text-muted tabular-nums" },
    },
  },
  {
    id: "column",
    header: t("learners.import.columns.column"),
    meta: {
      class: { th: "w-44" },
    },
  },
  {
    accessorKey: "name",
    header: t("common.name"),
  },
  {
    id: "result",
    header: t("learners.import.columns.result"),
    meta: {
      class: { th: "w-2/5" },
    },
  },
]);

const cleanColumns = computed<TableColumn<ReviewRow>[]>(() => [
  {
    accessorKey: "name",
    header: t("common.name"),
  },
  {
    id: "result",
    header: t("learners.import.columns.result"),
    meta: {
      class: { th: "w-1/2" },
    },
  },
]);

function rowsForSheet(sheetRows: ReviewRow[]): ReviewRow[] {
  return onlyProblems.value
    ? sheetRows.filter(row => row.state === "blocked" || row.state === "failed")
    : sheetRows;
}

function issueColumns(row: ReviewRow): string[] {
  return [
    ...new Set(row.issues.map(issue => issue.column).filter(Boolean)),
  ];
}

async function save() {
  const work = pending.value;
  if (!(await confirmBreaks(entries, records))) return;
  const count = (state: SetupState) => work.filter(entry => entry.state === state && entry.sheet !== "staff").length;
  const confirmed = await confirm({
    icon: "i-lucide-save",
    title: t("setup.confirm.title"),
    description: t("setup.confirm.description"),
    details: [
      {
        label: t("setup.states.new"),
        value: String(count("new")),
      },
      {
        label: t("setup.states.changed"),
        value: String(count("changed")),
      },
      ...(invitations.value > 0 && invitePeople.value
        ? [
            {
              label: t("setup.confirm.invitations"),
              value: String(invitations.value),
            },
          ]
        : []),
      ...(needFixing.value > 0
        ? [
            {
              label: t("setup.confirm.leftOut"),
              value: String(needFixing.value),
            },
          ]
        : []),
    ],
    confirmLabel: t("common.save"),
  });
  if (!confirmed) return;

  const kept = new Set(work.map(entryKey));
  const structure = entries.find(entry => entry.sheet === "school")?.body.calendar_structure ?? records.institution?.calendar_structure ?? "terms";
  const institutionId = await saveSetup(
    // Rows that wait are known to the others, but not sent.
    entries.map(entry => kept.has(entryKey(entry)) || entry.state === "blocked"
      ? entry
      : { ...entry, state: "same" as const }),
    records,
    defaultPeriodPlan[structure as keyof typeof defaultPeriodPlan].kind,
  );
  if (institutionId) emit("saved", institutionId);
}

useUnsavedChanges(() => saving.value || pending.value.length > 0);
</script>

<template>
  <div class="space-y-5">
    <!-- Top bar: file info + save actions without scrolling -->
    <div v-auto-animate>
      <section
        v-if="saving"
        key="saving"
        class="surface space-y-3 p-5 sm:p-6"
      >
        <p class="font-medium text-highlighted">
          {{ t("learners.import.saving", { done, total }) }}
        </p>

        <UProgress
          :model-value="done"
          :max="total"
        />

        <p class="text-sm text-muted">
          {{ waiting ? t("setup.waiting") : t("learners.import.savingHelp") }}
        </p>
      </section>

      <section
        v-else-if="finished"
        key="finished"
        class="surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6"
      >
        <div class="flex items-start gap-3">
          <UIcon
            :name="needFixing > 0 ? 'i-lucide-triangle-alert' : 'i-lucide-circle-check'"
            class="mt-0.5 size-6 shrink-0"
            :class="needFixing > 0 ? 'text-warning' : 'text-success'"
          />

          <div>
            <h2 class="type-card-title">
              {{ savedCount > 0
                ? t("setup.finished.title", { count: savedCount }, savedCount)
                : t("learners.import.finished.nothing") }}
            </h2>

            <p class="text-sm text-muted">
              {{ needFixing > 0
                ? t("setup.finished.leftOut")
                : learnerRows.length > 0
                  ? t("setup.finished.learners", { count: learnerRows.length }, learnerRows.length)
                  : t("setup.finished.all") }}
            </p>
          </div>
        </div>

        <UButton
          v-if="learnerRows.length > 0"
          :label="t('setup.finished.continue')"
          trailing-icon="i-lucide-arrow-right"
          @click="emit('learners')"
        />

        <UButton
          v-else-if="firstSheet && firstSheet.key !== 'learners'"
          :label="single ? t('setup.finished.open', { list: firstSheet.label }) : t('nav.dashboard')"
          :to="localePath(single ? setupSheets[firstSheet.key].path : '/dashboard')"
          trailing-icon="i-lucide-arrow-right"
        />
      </section>

      <section
        v-else
        key="actions"
        class="surface flex flex-wrap items-center justify-between gap-4 px-5 py-4"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <UIcon
            name="i-lucide-file-spreadsheet"
            class="size-5 shrink-0 text-primary"
          />

          <h2 class="type-card-title truncate">
            {{ fileName }}
          </h2>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <USwitch
            v-if="needFixing > 0"
            v-model="onlyProblems"
            :label="t('setup.onlyProblems')"
          />

          <USwitch
            v-if="invitations > 0"
            v-model="invitePeople"
            :label="t('setup.invite', { count: invitations }, invitations)"
          />

          <UButton
            :label="t('learners.import.another')"
            icon="i-lucide-rotate-ccw"
            color="neutral"
            variant="ghost"
            size="sm"
            @click="emit('restart')"
          />

          <UButton
            :label="t('setup.save', { count: pending.length }, pending.length)"
            icon="i-lucide-save"
            :disabled="pending.length === 0 || schoolBlocked"
            @click="save"
          />
        </div>
      </section>
    </div>

    <UAlert
      v-if="schoolBlocked"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="t('setup.schoolFirst.title')"
      :description="t('setup.schoolFirst.description')"
    />

    <!-- Collapsible per-sheet review: expands in place, auto-opens sheets with problems -->
    <section class="surface overflow-hidden">
      <UAccordion
        v-model="openSheets"
        :items="visibleSheets"
        type="multiple"
        :ui="{
          item: 'border-b border-default last:border-b-0',
          trigger: 'px-4 py-3.5 sm:px-5 hover:bg-muted/35 transition-colors',
          leadingIcon: 'size-4.5 text-primary',
          body: 'px-4 pb-4 pt-1 sm:px-5',
        }"
      >
        <template #default="{ item }">
          <span class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pe-2 text-start">
            <span class="font-medium text-highlighted">{{ item.label }}</span>

            <span class="flex flex-wrap items-center gap-3">
              <span
                v-for="count in item.counts"
                :key="count.state"
                class="flex items-center gap-1.5 text-xs font-normal text-toned tabular-nums sm:text-sm"
              >
                <UIcon
                  :name="count.icon"
                  class="size-3.5 sm:size-4"
                  :class="count.color"
                />
                {{ count.count }} {{ t(`setup.states.${count.state}`).toLowerCase() }}
              </span>
            </span>
          </span>
        </template>

        <template #body="{ item }">
          <AppDataTable
            :data="rowsForSheet(item.rows)"
            :columns="item.problems > 0 ? problemColumns : cleanColumns"
            :page-size="15"
          >
            <template #empty>
              <AppEmpty
                size="sm"
                icon="i-lucide-table-rows-split"
                :title="t('learners.import.view.empty')"
                class="py-6"
              />
            </template>

            <template #column-cell="{ row }">
              <div
                v-if="issueColumns(row.original).length > 0"
                class="flex flex-wrap gap-1"
              >
                <UBadge
                  v-for="col in issueColumns(row.original)"
                  :key="col"
                  :label="col"
                  color="warning"
                  variant="subtle"
                  size="sm"
                />
              </div>

              <span
                v-else
                class="text-dimmed"
              >—</span>
            </template>

            <template #name-cell="{ row }">
              <span class="font-medium text-highlighted">{{ row.original.name || "—" }}</span>
            </template>

            <template #result-cell="{ row }">
              <div class="space-y-1">
                <p
                  v-if="row.original.issues.length === 0"
                  class="flex items-center gap-2 text-toned"
                >
                  <UIcon
                    :name="looks[row.original.state].icon"
                    class="size-4 shrink-0"
                    :class="looks[row.original.state].color"
                  />
                  {{ t(`setup.states.${row.original.state}`) }}
                </p>

                <p
                  v-for="issue in row.original.issues"
                  :key="`${issue.column}:${issue.message}`"
                  class="flex gap-2 text-default"
                >
                  <UIcon
                    :name="looks[row.original.state].icon"
                    class="mt-0.5 size-4 shrink-0"
                    :class="looks[row.original.state].color"
                  />

                  <span>{{ issue.message }}</span>
                </p>

                <p
                  v-for="note in row.original.notes"
                  :key="note"
                  class="text-xs text-muted"
                >
                  {{ note }}
                </p>
              </div>
            </template>
          </AppDataTable>
        </template>
      </UAccordion>
    </section>
  </div>
</template>
