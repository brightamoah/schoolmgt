<script lang="ts" setup>
import type {
  ClassGroup,
  House,
  ImportLearnersResponse,
  LearnerImportChange,
  LearnerImportCheckResponse,
  LearnerImportCompareResponse,
  LearnerImportProblem,
} from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";
import type { DateOrder, SheetColumn, SheetRow } from "~/utils/learnerSheet";
import { blocksImport, LEARNER_IMPORT_BATCH } from "@athena/contracts";

/** The preview of a learner spreadsheet: collapsible status groups with row/column details only for issues. */
const { institutionId, columns, dateOrder, rows, classes, houses } = defineProps<{
  institutionId: string;
  columns: (SheetColumn | null)[];
  dateOrder: DateOrder;
  rows: SheetRow[];
  classes: ClassGroup[];
  houses: House[];
}>();

const emit = defineEmits<{
  restart: [];
}>();

type State = "unchecked" | "ready" | "update" | "blocked" | "existing" | "added" | "updated";
interface RowIssue {
  column: string;
  message: string;
}
type Reviewed = SheetRow & {
  className: string;
  problems: string[];
  issueList: RowIssue[];
  notes: string[];
  state: State;
};

const { t } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { showError } = useServerToast();
const { labels, learnerTemplate, download } = useLearnerSheet();

const allowDuplicates = ref<boolean>(false);
const overrideCapacity = ref<boolean>(false);
const saved = ref<Map<number, "added" | "updated">>(new Map());
const found = ref<Map<number, LearnerImportProblem[]>>(new Map());
/** What rows about known learners change; nothing for a row that says what is stored already. */
const changes = ref<Map<number, LearnerImportChange[]>>(new Map());
const checking = ref<boolean>(false);
/** Until the server answered, nobody knows who is new. */
const checked = ref<boolean>(false);
const checkError = ref<unknown>(null);
const saving = ref<boolean>(false);
const target = ref<number>(0);
let checkRun = 0;

type Waiting = { row: number; learner: NonNullable<SheetRow["learner"]>; defaulted: SheetRow["defaulted"] };

function batches(items: Waiting[]): Waiting[][] {
  return Array.from({
    length: Math.ceil(items.length / LEARNER_IMPORT_BATCH),
  }, (_, index) =>
    items.slice(index * LEARNER_IMPORT_BATCH, (index + 1) * LEARNER_IMPORT_BATCH));
}

/** Asks the server about every row that is not saved yet: what is in the way, and what would change. */
async function check() {
  const run = ++checkRun;
  const waiting = rows.flatMap(({ row, learner, defaulted }): Waiting[] => learner && !saved.value.has(row)
    ? [
        { row, learner, defaulted },
      ]
    : []);
  checkError.value = null;
  if (waiting.length === 0) {
    found.value = new Map();
    changes.value = new Map();
    checking.value = false;
    checked.value = true;
    return;
  }

  checking.value = true;
  try {
    const { data } = await $fetch<LearnerImportCheckResponse>("/api/learners/import/check", {
      method: "POST",
      body: {
        institution_id: institutionId,
        rows: waiting.map(({ row, learner }) => ({
          row,
          first_name: learner.first_name,
          last_name: learner.last_name,
          date_of_birth: learner.date_of_birth ?? null,
          admission_number: learner.admission_number || null,
          class_group_id: learner.enrolment?.class_group_id ?? null,
          house_id: learner.house_id ?? null,
        })),
      },
    });
    const problems = new Map<number, LearnerImportProblem[]>();
    for (const issue of data.issues) {
      problems.set(issue.row, [
        ...(problems.get(issue.row) ?? []),
        issue.problem,
      ]);
    }

    const compared = new Map<number, LearnerImportChange[]>();
    const parts = batches(waiting.filter(({ row }) => problems.get(row)?.includes("already_added")));
    // Three at a time: quick for a whole school, without flooding the server.
    for (let start = 0; start < parts.length; start += 3) {
      if (run !== checkRun) return;
      const answers = await Promise.all(parts.slice(start, start + 3).map(part =>
        $fetch<LearnerImportCompareResponse>("/api/learners/import/compare", {
          method: "POST",
          body: { institution_id: institutionId, rows: part },
        })));
      for (const { row, changes: list } of answers.flatMap(answer => answer.data)) compared.set(row, list);
    }
    if (run !== checkRun) return;
    found.value = problems;
    changes.value = compared;
    checked.value = true;
  }
  catch (error) {
    if (run === checkRun) checkError.value = error;
  }
  finally {
    if (run === checkRun) checking.value = false;
  }
}
onMounted(check);
watch(() => rows, () => {
  checked.value = false;
  if (!saving.value) void check();
});

const choices = computed(() => ({
  allow_duplicates: allowDuplicates.value,
  override_capacity: overrideCapacity.value,
}));

const classNames = computed(() => new Map(classes.map(item => [item.id, item.name])));

function changeLabel(change: LearnerImportChange): string {
  return change === "guardians"
    ? t("learners.import.guardians")
    : labels.value[change];
}

function serverIssueColumn(problem: LearnerImportProblem): string {
  if (problem === "admission_number_taken" || problem === "admission_number_repeated") {
    return labels.value.admission_number;
  }
  if (problem === "class_unavailable" || problem === "class_full") {
    return labels.value.class;
  }
  if (problem === "house_unavailable") {
    return labels.value.house;
  }
  return "";
}

function stateOf(row: SheetRow, blocked: boolean): State {
  const done = saved.value.get(row.row);
  if (done) return done;
  if (!row.learner || blocked) return "blocked";
  if (!checked.value) return "unchecked";
  if (!found.value.get(row.row)?.includes("already_added")) return "ready";
  return changes.value.get(row.row)?.length
    ? "update"
    : "existing";
}

const reviewed = computed<Reviewed[]>(() => rows.map((row) => {
  const server = found.value.get(row.row) ?? [];
  const blocking = server.filter(problem => blocksImport(problem, choices.value));
  const state = stateOf(row, blocking.length > 0);
  const issueList: RowIssue[] = [
    ...row.issues.map((issue) => {
      const column = labels.value[issue.column];
      return {
        column,
        message: t(`learners.import.issues.${issue.problem}`, {
          column,
          number: issue.column.replace(/\D/g, ""),
        }),
      };
    }),
    ...blocking.map(problem => ({
      column: serverIssueColumn(problem),
      message: t(`learners.import.issues.${problem}`),
    })),
  ];
  return {
    ...row,
    className: classNames.value.get(row.classId ?? "") ?? "",
    issueList,
    problems: issueList.map(item => item.message),
    notes: [
      ...(state === "update" || state === "updated"
        ? [
            (changes.value.get(row.row) ?? []).map(changeLabel).join(", "),
          ].filter(Boolean)
        : []),
      ...server.filter(problem => problem !== "already_added" && !blocking.includes(problem)).map(problem => t(`learners.import.issues.${problem}`)),
    ],
    state,
  };
}));

const byState = computed(() => Object.groupBy(reviewed.value, row => row.state));
const count = (state: State) => byState.value[state]?.length ?? 0;
const pendingRows = computed<Reviewed[]>(() => reviewed.value.filter(row => row.state === "ready" || row.state === "update"));
const blocked = computed<Reviewed[]>(() => byState.value.blocked ?? []);
function hasProblem(problem: LearnerImportProblem) {
  return [
    ...found.value.values(),
  ].some(list => list.includes(problem));
}
/** Also when the whole file was imported before, so there is nothing to do. */
const finished = computed<boolean>(() => !saving.value && !checking.value && !checkError.value && pendingRows.value.length === 0
  && (saved.value.size > 0 || (count("existing") > 0 && blocked.value.length === 0)));

const looks: Record<State, { icon: string; color: string }> = {
  unchecked: { icon: "i-lucide-clock", color: "text-muted" },
  ready: { icon: "i-lucide-user-plus", color: "text-success" },
  update: { icon: "i-lucide-user-pen", color: "text-info" },
  existing: { icon: "i-lucide-users", color: "text-muted" },
  blocked: { icon: "i-lucide-triangle-alert", color: "text-warning" },
  added: { icon: "i-lucide-circle-check", color: "text-success" },
  updated: { icon: "i-lucide-circle-check", color: "text-success" },
};
const stats = computed(() => ([
  "ready",
  "update",
  "existing",
  "blocked",
] as const).map(key => ({
  key,
  value: count(key),
  ...looks[key],
})));

const groups = computed(() => {
  const savedRows = [
    ...(byState.value.added ?? []),
    ...(byState.value.updated ?? []),
  ];
  return [
    {
      value: "blocked",
      label: t("learners.import.stats.blocked"),
      rows: blocked.value,
      hasProblems: true,
      ...looks.blocked,
    },
    {
      value: "update",
      label: t("learners.import.stats.update"),
      rows: byState.value.update ?? [],
      hasProblems: false,
      ...looks.update,
    },
    {
      value: "ready",
      label: t("learners.import.stats.ready"),
      rows: byState.value.ready ?? [],
      hasProblems: false,
      ...looks.ready,
    },
    {
      value: "existing",
      label: t("learners.import.stats.existing"),
      rows: byState.value.existing ?? [],
      hasProblems: false,
      ...looks.existing,
    },
    {
      value: "saved",
      label: t("setup.states.saved"),
      rows: savedRows,
      hasProblems: false,
      ...looks.added,
    },
  ].filter(group => group.rows.length > 0);
});

const openGroups = ref<string[]>([]);
watch(
  () => [checked.value, blocked.value.length] as const,
  ([isChecked, blockedCount]) => {
    if (isChecked && blockedCount > 0 && !openGroups.value.includes("blocked")) {
      openGroups.value = ["blocked"];
    }
  },
  { immediate: true },
);

const problemColumns = computed<TableColumn<Reviewed>[]>(() => [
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
    header: t("learners.columns.name"),
  },
  {
    id: "result",
    header: t("learners.import.columns.result"),
    meta: {
      class: { th: "w-2/5" },
    },
  },
]);

const cleanColumns = computed<TableColumn<Reviewed>[]>(() => [
  {
    accessorKey: "name",
    header: t("learners.columns.name"),
  },
  {
    id: "class",
    header: labels.value.class,
    cell: ({ row }) => row.original.className || t("learners.notPlaced"),
  },
  {
    id: "result",
    header: t("learners.import.columns.result"),
    meta: {
      class: { th: "w-2/5" },
    },
  },
]);

function issueColumns(row: Reviewed): string[] {
  return [
    ...new Set(row.issueList.map(issue => issue.column).filter(Boolean)),
  ];
}

async function save() {
  const queue = pendingRows.value;
  const [adding, updating] = [
    count("ready"),
    count("update"),
  ];
  const confirmed = await confirm({
    icon: "i-lucide-save",
    title: t("learners.import.confirm.title", { count: queue.length }, queue.length),
    description: updating > 0
      ? t("learners.import.confirm.updates")
      : t("learners.import.confirm.description"),
    details: ([
      "ready",
      "update",
      "existing",
      "blocked",
    ] as const).map(key => ({
      label: t(`learners.import.stats.${key}`),
      value: String(key === "ready"
        ? adding
        : count(key)),
    })),
    confirmLabel: t("learners.import.save", { count: queue.length }, queue.length),
  });
  if (!confirmed) return;

  saving.value = true;
  target.value = saved.value.size + queue.length;
  // Typed admission numbers go first, so a generated one never takes a number the file still needs.
  const parts = batches([...queue]
    .sort((a, b) => Number(!a.learner?.admission_number) - Number(!b.learner?.admission_number) || a.row - b.row)
    .map(({ row, learner, defaulted }) => ({ row, learner: learner!, defaulted })));
  try {
    for (const part of parts) {
      const { data } = await $fetch<ImportLearnersResponse>("/api/learners/import", {
        method: "POST",
        body: { institution_id: institutionId, ...choices.value, rows: part },
      });
      const known = new Set([
        ...data.updated,
        ...data.unchanged,
      ]);
      saved.value = new Map([
        ...saved.value,
        ...part.map(({ row }): [number, "added" | "updated"] => [
          row,
          known.has(row)
            ? "updated"
            : "added",
        ]),
      ]);
    }
  }
  catch (error) {
    showError(error);
    // The answer may have been lost after the rows were saved; checking again finds them.
    await check();
  }
  finally {
    saving.value = false;
  }
}

/** The rows that were left out, with the reason, to correct and choose again. */
function downloadBlocked() {
  return download(learnerTemplate({
    classes: {
      values: classes.map(item => item.name),
    },
    houses: {
      values: houses.map(house => house.name),
    },
    rows: blocked.value.map(row => typedCells(row, columns, dateOrder)),
    notes: blocked.value.map(row => row.problems.join(" ")),
  }), t("learners.import.leftOutName"));
}

useUnsavedChanges(() => saving.value || (saved.value.size === 0 && rows.length > 0 && !finished.value));
</script>

<template>
  <div class="space-y-5">
    <dl class="surface grid grid-cols-2 divide-y divide-default overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
      <div
        v-for="stat in stats"
        :key="stat.key"
        class="space-y-1 p-4 sm:p-5"
      >
        <dt class="flex items-center gap-2 text-xs text-muted sm:text-sm">
          <UIcon
            :name="stat.icon"
            class="size-4 shrink-0"
            :class="[stat.color]"
          />
          {{ t(`learners.import.stats.${stat.key}`) }}
        </dt>

        <dd class="text-xl font-semibold tracking-tight text-highlighted tabular-nums sm:text-2xl">
          <USkeleton
            v-if="!checked && checking"
            class="my-1 h-6 w-14"
          />

          <template v-else>
            {{ stat.value }}
          </template>
        </dd>
      </div>
    </dl>

    <div v-auto-animate>
      <section
        v-if="finished"
        key="finished"
        class="surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6"
      >
        <div class="flex items-start gap-3">
          <UIcon
            :name="saved.size > 0 ? 'i-lucide-party-popper' : 'i-lucide-circle-check'"
            class="mt-0.5 size-6 shrink-0 text-primary"
          />

          <div>
            <h2 class="type-card-title">
              {{ saved.size > 0
                ? t("learners.import.finished.title", { added: count("added"), updated: count("updated") })
                : t("learners.import.finished.nothing") }}
            </h2>

            <p class="text-sm text-muted">
              {{ blocked.length > 0
                ? t("learners.import.finished.leftOut", { count: blocked.length }, blocked.length)
                : t("learners.import.finished.all") }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="blocked.length > 0"
            :label="t('learners.import.downloadBlocked')"
            icon="i-lucide-download"
            color="neutral"
            variant="outline"
            @click="downloadBlocked"
          />

          <UButton
            :label="t('learners.import.another')"
            color="neutral"
            variant="outline"
            @click="emit('restart')"
          />

          <UButton
            :label="t('learners.import.finished.open')"
            :to="localePath('/learners')"
            trailing-icon="i-lucide-arrow-right"
          />
        </div>
      </section>

      <section
        v-else-if="saving"
        key="saving"
        class="surface space-y-3 p-5 sm:p-6"
      >
        <p class="font-medium text-highlighted">
          {{ t("learners.import.saving", { done: saved.size, total: target }) }}
        </p>

        <UProgress
          :model-value="saved.size"
          :max="target"
        />

        <p class="text-sm text-muted">
          {{ t("learners.import.savingHelp") }}
        </p>
      </section>

      <AppLoadError
        v-else-if="checkError"
        key="error"
        :title="t('learners.import.checkError')"
        :error="checkError"
        @retry="check"
      />

      <section
        v-else
        key="actions"
        class="flex flex-wrap items-center justify-between gap-4"
      >
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <USwitch
            v-if="hasProblem('possible_duplicate')"
            v-model="allowDuplicates"
            :label="t('learners.import.allowDuplicates')"
          />

          <USwitch
            v-if="hasProblem('class_full')"
            v-model="overrideCapacity"
            :label="t('learners.import.overrideCapacity')"
          />
        </div>

        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="blocked.length > 0"
            :label="t('learners.import.downloadBlocked')"
            icon="i-lucide-download"
            color="neutral"
            variant="outline"
            :disabled="checking"
            @click="downloadBlocked"
          />

          <UButton
            :label="checked ? t('learners.import.save', { count: pendingRows.length }, pendingRows.length) : t('learners.import.checking')"
            icon="i-lucide-save"
            :loading="checking"
            :disabled="checking || pendingRows.length === 0"
            @click="save"
          />
        </div>
      </section>
    </div>

    <!-- Collapsible status sections: issues open immediately with Row + Column; valid groups stay clean -->
    <section
      v-if="groups.length > 0"
      class="surface overflow-hidden"
    >
      <UAccordion
        v-model="openGroups"
        :items="groups"
        type="multiple"
        :ui="{
          item: 'border-b border-default last:border-b-0',
          trigger: 'px-4 py-3.5 sm:px-5 hover:bg-muted/35 transition-colors',
          body: 'px-4 pb-4 pt-1 sm:px-5',
        }"
      >
        <template #leading="{ item }">
          <UIcon
            :name="item.icon"
            class="size-4.5 shrink-0"
            :class="item.color"
          />
        </template>

        <template #default="{ item }">
          <span class="flex items-center justify-between gap-3 pe-2 text-start">
            <span class="font-medium text-highlighted">{{ item.label }}</span>

            <UBadge
              :label="String(item.rows.length)"
              :color="item.hasProblems ? 'warning' : 'neutral'"
              variant="subtle"
              size="sm"
            />
          </span>
        </template>

        <template #body="{ item }">
          <AppDataTable
            :data="item.rows"
            :columns="item.hasProblems ? problemColumns : cleanColumns"
            :loading="checking"
            :page-size="15"
          >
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
              <ul
                v-if="row.original.state === 'blocked'"
                class="space-y-1"
              >
                <li
                  v-for="problem in row.original.issueList"
                  :key="`${problem.column}:${problem.message}`"
                  class="flex gap-2 text-default"
                >
                  <UIcon
                    name="i-lucide-triangle-alert"
                    class="mt-0.5 size-4 shrink-0 text-warning"
                  />

                  <span>{{ problem.message }}</span>
                </li>
              </ul>

              <div
                v-else
                class="space-y-1"
              >
                <p class="flex items-center gap-2 text-toned">
                  <UIcon
                    :name="looks[row.original.state].icon"
                    class="size-4 shrink-0"
                    :class="looks[row.original.state].color"
                  />
                  {{ t(`learners.import.state.${row.original.state}`) }}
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
