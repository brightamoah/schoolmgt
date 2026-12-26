<script lang="ts" setup>
import type { SetupRecordsResponse } from "@athena/contracts";
import type { SetupEntry, SetupInput, SetupKey } from "~/utils/setupSheets";
import type { SheetTable } from "~/utils/sheetTable";
import type { FileSheet } from "~/utils/workbook";
import { defaultPeriodPlan, LEARNER_IMPORT_LIMIT } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: ["settings.manage", "academics.manage"],
  pageTitle: "setup.title",
  pageDescription: "setup.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const route = useRoute();
const { current, loading: schoolLoading, error: schoolError, refresh: refreshSchools, select } = useCurrentInstitution();
const { words, allowed, canAddLearners, downloadList, downloadAll } = useSetupSheets();
const { choiceLabel, countries } = useLearnerSheet();

/** One list, when the page is opened from that list; otherwise the whole school. */
const list = computed<SetupKey | null>(() => allowed.value.find(key => key === route.query.list) ?? null);

const institutionId = computed<string | undefined>(() => current.value?.id);
const { data, status, error: recordsError, refresh } = useFetch<SetupRecordsResponse>("/api/setup", {
  method: "GET",
  key: () => `setup-${institutionId.value ?? "new"}`,
  query: { institution_id: institutionId },
  lazy: true,
  immediate: !schoolLoading.value,
});
// A tenant without a school has nothing to wait for either.
watch(schoolLoading, (loading) => {
  if (!loading && !data.value) void refresh();
});
const records = computed(() => data.value?.data ?? null);
const loadError = computed(() => schoolError.value || recordsError.value);

async function retry() {
  await refreshSchools();
  await refresh();
}

// ── The file ───────────────────────────────────────────────────────────────────────────────────

const ROW_LIMIT = 1000;
const file = ref<File | null>(null);
const fileName = ref<string>("");
const problem = ref<string>("");
const reading = ref<boolean>(false);
const inputs = shallowRef<SetupInput[]>([]);
const learners = shallowRef<SheetTable | null>(null);
const step = ref<"file" | "review" | "learners">("file");

function clear() {
  inputs.value = [];
  learners.value = null;
  fileName.value = "";
  problem.value = "";
  file.value = null;
  step.value = "file";
}
watch([
  list,
  () => route.fullPath,
], clear);

/** The rows of one sheet, by column. Someone's own spreadsheet works for one list, by its headings. */
function readSheet(sheets: FileSheet[], key: SetupKey): SetupInput {
  if (key === "school") {
    const form = templateForm(sheets, key);
    const answers = Object.entries(form ?? {});
    return {
      key,
      rows: answers.some(([, answer]) => answer.value)
        ? [
            {
              row: answers[0]![1].row,
              cells: Object.fromEntries(answers.map(([column, answer]) => [column, answer.value])),
            },
          ]
        : [],
    };
  }
  const table = templateTable(sheets, key) ?? (list.value === key
    ? firstTable(sheets)
    : null);
  const { columns } = setupSheets[key];
  const keys = table?.keys ?? table?.header.map((heading) => {
    const plain = plainText(heading);
    return columns.find(column => plainText(t(column.label)) === plain || plainText(column.key) === plain)?.key ?? null;
  }) ?? [];
  return {
    key,
    rows: (table?.lines ?? []).map(({ row, cells }) => ({
      row,
      cells: Object.fromEntries(keys.flatMap((column, index) => column
        ? [
            [column, cells[index] ?? ""],
          ]
        : [])),
    })).filter(({ cells }) => Object.values(cells).some(Boolean)),
  };
}

watch(file, async (chosen) => {
  if (!chosen) return;
  reading.value = true;
  problem.value = "";
  try {
    const sheets = await readSheetFile(chosen);
    const keys = list.value
      ? listSheets(list.value)
      : allowed.value;
    const found = keys.map(key => readSheet(sheets, key));
    const people = !list.value && canAddLearners.value
      ? templateTable(sheets, "learners")
      : null;
    const largest = Math.max(...found.map(input => input.rows.length));
    if (largest > ROW_LIMIT || (people?.lines.length ?? 0) > LEARNER_IMPORT_LIMIT) {
      problem.value = t("setup.problems.tooMany", { limit: ROW_LIMIT, learners: LEARNER_IMPORT_LIMIT });
    }
    else if (largest === 0 && !people?.lines.length) {
      problem.value = t(list.value
        ? "setup.problems.emptyList"
        : "setup.problems.empty");
    }
    else {
      inputs.value = found;
      learners.value = people?.lines.length
        ? people
        : null;
      fileName.value = chosen.name;
      step.value = "review";
    }
  }
  catch {
    problem.value = t(chosen.size > SHEET_FILE_LIMIT
      ? "learners.import.problems.tooLarge"
      : "learners.import.problems.unreadable");
  }
  finally {
    reading.value = false;
    file.value = null;
  }
});

/** Dates typed as text; dates Excel knows are not in question. */
const dateOrder = computed(() => dateOrderOf(inputs.value.flatMap(({ key, rows }) =>
  setupSheets[key].columns.filter(column => column.kind === "date").flatMap(column => rows.map(({ cells }) => cells[column.key] ?? "")))) ?? "day");

/** Compared with the school as it was when the file was opened, until everything was tried. */
const compared = shallowRef<typeof records.value>(null);
watch([inputs, records], () => {
  if (step.value === "file" || !compared.value) compared.value = records.value;
}, { immediate: true });

const entries = computed<SetupEntry[]>(() => compared.value
  ? planSetup(inputs.value, compared.value, {
      words,
      dateOrder: dateOrder.value,
      periodKind: defaultPeriodPlan[compared.value.institution?.calendar_structure ?? "terms"].kind,
    })
  : []);

/** Learners are checked early against the classes and houses the file is about to add. */
const learnerRows = computed<SheetRow[]>(() => {
  if (!learners.value || !compared.value) return [];
  const added = (sheet: SetupKey) => entries.value
    .filter(entry => entry.sheet === sheet)
    .map(entry => ({ id: "01900000-0000-7000-8000-000000000000", name: entry.name, code: entry.cells.code ?? "" }));
  const columns = learners.value.keys!.map(key => sheetColumns.find(column => column === key) ?? null);
  const context = {
    dateOrder: "day" as const,
    admissionDate: todayIsoDate(),
    phoneCountry: compared.value.institution?.country_code
      ?? (String(entries.value.find(entry => entry.sheet === "school")?.body.country_code ?? "") || null),
    classes: [
      ...compared.value.classes,
      ...added("classes"),
    ],
    houses: [
      ...compared.value.houses,
      ...added("houses"),
    ],
    countries: countries(),
    choiceLabel,
  };
  return learners.value.lines.map(({ cells, row }) => readSheetRow(cells, row, columns, context));
});

/** Everything that was read before the file was saved is out of date now. */
async function onSaved(id: string) {
  clearNuxtData(key => /^(?:academic|learner|setup|dashboard)-/.test(key) && key !== `setup-${institutionId.value ?? "new"}`);
  await refreshSchools();
  select(id);
  await refresh();
  compared.value = records.value;
}

const guide = computed<string[]>(() => list.value
  ? ["download", "existing", "own"]
  : [
      "download",
      "dropdowns",
      "existing",
      "check",
    ]);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="max-w-2xl text-sm text-pretty text-muted">
        {{ list ? t("setup.introList", { list: t(setupSheets[list].name) }) : t("setup.intro") }}
      </p>

      <AcademicsSchoolSwitcher v-if="step === 'file'" />
    </div>

    <div v-auto-animate>
      <AppLoadError
        v-if="loadError && !records"
        key="error"
        :title="t('setup.loadError')"
        :error="loadError"
        @retry="retry"
      />

      <SettingsSkeleton
        v-else-if="!records"
        key="loading"
        :rows="4"
      />

      <div
        v-else-if="step === 'file'"
        key="file"
        class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
      >
        <section class="surface divide-y divide-default">
          <div class="space-y-4 p-5 sm:p-6">
            <div>
              <h2 class="type-card-title">
                {{ t("setup.download.title") }}
              </h2>

              <p class="text-sm text-muted">
                {{ list ? t(setupSheets[list].about) : t("setup.download.description") }}
              </p>
            </div>

            <ul
              v-if="!list"
              class="flex flex-wrap gap-x-5 gap-y-2.5 text-sm text-toned"
            >
              <li
                v-for="key in allowed"
                :key="key"
                class="flex items-center gap-2"
              >
                <UIcon
                  :name="setupSheets[key].icon"
                  class="size-4 text-primary"
                />
                {{ t(setupSheets[key].name) }}
              </li>

              <li
                v-if="canAddLearners"
                class="flex items-center gap-2"
              >
                <UIcon
                  name="i-lucide-backpack"
                  class="size-4 text-primary"
                />
                {{ t("nav.learners") }}
              </li>
            </ul>

            <UButton
              :label="t('setup.download.action')"
              icon="i-lucide-download"
              :disabled="status === 'pending'"
              loading-auto
              @click="list ? downloadList(list, records) : downloadAll(records)"
            />
          </div>

          <div class="space-y-4 p-5 sm:p-6">
            <h2 class="type-card-title">
              {{ t("setup.upload.title") }}
            </h2>

            <UFileUpload
              v-model="file"
              accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              :label="t('learners.import.drop')"
              :description="t('setup.upload.help')"
              icon="i-lucide-file-spreadsheet"
              :preview="false"
              :disabled="reading"
              :ui="{ avatar: 'bg-transparent text-primary', base: 'min-h-44' }"
              class="w-full"
            />

            <UAlert
              v-if="problem"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="problem"
            />
          </div>
        </section>

        <aside class="space-y-4">
          <h2 class="type-card-title">
            {{ t("learners.import.guide.title") }}
          </h2>

          <ul class="space-y-3 text-sm text-toned">
            <li
              v-for="item in guide"
              :key="item"
              class="flex gap-2.5"
            >
              <UIcon
                name="i-lucide-check"
                class="mt-0.5 size-4 shrink-0 text-primary"
              />
              {{ t(`setup.tips.${item}`) }}
            </li>
          </ul>
        </aside>
      </div>

      <SetupReview
        v-else-if="step === 'review'"
        key="review"
        :entries="entries"
        :records="compared ?? records"
        :learner-rows="learnerRows"
        :file-name="fileName"
        :single="Boolean(list)"
        @restart="clear"
        @saved="onSaved"
        @learners="step = 'learners'"
      />

      <LearnersImportTable
        v-else-if="learners"
        key="learners"
        :table="learners"
        :file-name="fileName"
        @restart="clear"
      />
    </div>
  </div>
</template>
