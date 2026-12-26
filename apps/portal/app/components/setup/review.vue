<script lang="ts" setup>
import type { TableColumn } from "@nuxt/ui";
import type { SchoolRecords, SetupEntry, SetupKey, SetupState } from "~/utils/setupSheets";
import { defaultPeriodPlan } from "@athena/contracts";
import { entryKey } from "~/composables/useSetupImport";

/** Every row of a setup file by sheet: what is new, what changes, what needs fixing, and saving it. */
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
interface ReviewRow {
  key: string;
  row: number;
  name: string;
  state: SetupState | "saved" | "failed";
  problems: string[];
  notes: string[];
}

const { t } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { labels: learnerLabels } = useLearnerSheet();
const { saving, waiting, done, total, outcomes, confirmBreaks, save: saveSetup } = useSetupImport();

const invitePeople = ref<boolean>(true);
const onlyProblems = ref<boolean>(false);
const chosenSheet = ref<SheetId | null>(null);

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
    problems: outcome
      ? [outcome]
      : entry.issues.map(issue => t(`setup.issues.${issue.problem}`, {
          column: columnLabel(entry.sheet, issue.column),
        })),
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
    problems: row.issues.map(issue => t(`learners.import.issues.${issue.problem}`, {
      column: learnerLabels.value[issue.column],
      number: issue.column.replace(/\D/g, ""),
    })),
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
    name: t(setupSheets[key].name),
    icon: setupSheets[key].icon,
    rows: entries.filter(entry => entry.sheet === key).map(setupRow),
  })),
  {
    key: "learners" as SheetId,
    name: t("nav.learners"),
    icon: "i-lucide-backpack",
    rows: learnerRows.map(learnerRow),
  },
].filter(sheet => sheet.rows.length > 0).map((sheet) => {
  const counts = Object.groupBy(sheet.rows, row => row.state);
  return {
    ...sheet,
    problems: (counts.blocked?.length ?? 0) + (counts.failed?.length ?? 0),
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
/** Opens on the first sheet that needs attention. */
const sheet = computed(() => sheets.value.find(item => item.key === chosenSheet.value)
  ?? sheets.value.find(item => item.problems > 0)
  ?? sheets.value[0]);
const shown = computed<ReviewRow[]>(() => (sheet.value?.rows ?? []).filter(row =>
  !onlyProblems.value || row.state === "blocked" || row.state === "failed"));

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

const tableColumns = computed<TableColumn<ReviewRow>[]>(() => [
  {
    accessorKey: "row",
    header: t("learners.import.columns.row"),
    meta: {
      class: { th: "w-20", td: "text-muted tabular-nums" },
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
      class: { th: "w-1/2" },
    },
  },
]);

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
  <div class="space-y-6">
    <section class="surface overflow-hidden">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-default px-5 py-4">
        <div class="flex min-w-0 items-center gap-2.5">
          <UIcon
            name="i-lucide-file-spreadsheet"
            class="size-5 shrink-0 text-primary"
          />

          <h2 class="type-card-title truncate">
            {{ fileName }}
          </h2>
        </div>

        <UButton
          :label="t('learners.import.another')"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          :disabled="saving"
          @click="emit('restart')"
        />
      </header>

      <ul class="divide-y divide-default">
        <li
          v-for="item in sheets"
          :key="item.key"
        >
          <UButton
            color="neutral"
            variant="ghost"
            block
            :icon="item.icon"
            :aria-current="item.key === sheet?.key"
            class="flex-wrap justify-start gap-x-3 rounded-none px-5 py-3"
            :class="item.key === sheet?.key ? 'bg-elevated/60' : ''"
            @click="chosenSheet = item.key"
          >
            <span class="min-w-40 flex-1 text-start font-medium text-highlighted">{{ item.name }}</span>

            <span
              v-for="count in item.counts"
              :key="count.state"
              class="flex items-center gap-1.5 text-sm font-normal text-toned tabular-nums"
            >
              <UIcon
                :name="count.icon"
                class="size-4"
                :class="count.color"
              />
              {{ count.count }} {{ t(`setup.states.${count.state}`).toLowerCase() }}
            </span>
          </UButton>
        </li>
      </ul>
    </section>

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
          v-else-if="sheet && sheet.key !== 'learners'"
          :label="single ? t('setup.finished.open', { list: sheet.name }) : t('nav.dashboard')"
          :to="localePath(single ? setupSheets[sheet.key].path : '/dashboard')"
          trailing-icon="i-lucide-arrow-right"
        />
      </section>

      <section
        v-else
        key="actions"
        class="flex flex-wrap items-center justify-between gap-4"
      >
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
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
        </div>

        <UButton
          :label="t('setup.save', { count: pending.length }, pending.length)"
          icon="i-lucide-save"
          :disabled="pending.length === 0 || schoolBlocked"
          @click="save"
        />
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

    <section
      v-if="sheet"
      class="space-y-3"
    >
      <h2 class="type-card-title">
        {{ sheet.name }}
      </h2>

      <AppDataTable
        :key="sheet.key"
        :data="shown"
        :columns="tableColumns"
        :page-size="20"
      >
        <template #empty>
          <p class="py-8 text-center text-sm text-muted">
            {{ t("learners.import.view.empty") }}
          </p>
        </template>

        <template #name-cell="{ row }">
          <span class="font-medium text-highlighted">{{ row.original.name || "—" }}</span>
        </template>

        <template #result-cell="{ row }">
          <div class="space-y-1">
            <p
              v-if="row.original.problems.length === 0"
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
              v-for="problem in row.original.problems"
              :key="problem"
              class="flex gap-2 text-default"
            >
              <UIcon
                :name="looks[row.original.state].icon"
                class="mt-0.5 size-4 shrink-0"
                :class="looks[row.original.state].color"
              />
              {{ problem }}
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
    </section>
  </div>
</template>
