<script lang="ts" setup>
import type { SheetLearner } from "@athena/contracts";
import type { ImportedMark, MarkProblem } from "~/utils/markSheet";

const { learners, maxScore, title } = defineProps<{
  learners: SheetLearner[];
  maxScore: number;
  /** Names the downloaded list. */
  title: string;
}>();
const emit = defineEmits<{ imported: [marks: ImportedMark[]] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const file = ref<File | null>(null);
const rows = shallowRef<string[][]>([]);
const pasted = ref<string>("");
const unreadable = ref<string>("");
const openSections = ref<string[]>([]);

function clear() {
  file.value = null;
  rows.value = [];
  pasted.value = "";
  unreadable.value = "";
  openSections.value = [];
}
watch(open, (value) => {
  if (value) clear();
});

watch(pasted, (text) => {
  unreadable.value = "";
  rows.value = text.trim()
    ? parseCells(text)
    : [];
});
watch(file, async (chosen) => {
  if (!chosen) return;
  unreadable.value = "";
  try {
    rows.value = (await readSheetFile(chosen)).find(sheet => sheet.rows.length > 0)?.rows ?? [];
  }
  catch {
    unreadable.value = t(chosen.size > SHEET_FILE_LIMIT
      ? "learners.import.problems.tooLarge"
      : "learners.import.problems.unreadable");
  }
});

const learnersById = computed(() => new Map(learners.map(item => [item.learner_id, item])));

const result = computed(() => (rows.value.length > 0
  ? readMarks(rows.value, learners, maxScore)
  : null));
const problem = computed<string>(() => unreadable.value
  || (rows.value.length > 0 && !result.value
    ? t("assessment.import.noMatch")
    : ""));

function problemColumn(item: MarkProblem): string {
  return item.reason === "score"
    ? t("assessment.import.score")
    : t("learners.columns.admissionNumber");
}

const sections = computed(() => {
  if (!result.value) return [];
  return [
    ...(result.value.problems.length > 0
      ? [
          {
            value: "problems",
            label: t("assessment.import.skipped", { count: result.value.problems.length }, result.value.problems.length),
            icon: "i-lucide-triangle-alert",
            color: "text-warning",
            count: result.value.problems.length,
          },
        ]
      : []),
    ...(result.value.marks.length > 0
      ? [
          {
            value: "ready",
            label: t("assessment.import.ready", { count: result.value.marks.length }, result.value.marks.length),
            icon: "i-lucide-circle-check",
            color: "text-success",
            count: result.value.marks.length,
          },
        ]
      : []),
  ];
});

watch(result, (next) => {
  openSections.value = next && next.problems.length > 0
    ? ["problems"]
    : [];
});

function downloadList() {
  const lines = learners.map(learner => [
    learner.admission_number,
    learnerFullName(learner),
    String(learner.score ?? ""),
  ]);
  downloadText(toCsv([
    [
      t("learners.columns.admissionNumber"),
      t("common.name"),
      t("assessment.import.score"),
    ],
    ...lines,
  ]), `${title.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.csv`, "text/csv");
}

function apply() {
  if (!result.value) return;
  emit("imported", result.value.marks);
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('assessment.import.title')"
    :description="t('assessment.import.description')"
  >
    <template #body>
      <div class="space-y-4">
        <div class="flex justify-end">
          <UButton
            :label="t('assessment.import.download')"
            icon="i-lucide-file-down"
            color="neutral"
            variant="outline"
            size="sm"
            @click="downloadList"
          />
        </div>

        <FormFileDropzone
          v-model="file"
          accept=".xlsx,.csv,.txt"
          :label="t('assessment.import.file')"
          :description="t('learners.import.dropHelp')"
          compact
        />

        <UCollapsible class="space-y-2.5">
          <UButton
            :label="t('learners.import.pasteToggle')"
            icon="i-lucide-clipboard-paste"
            trailing-icon="i-lucide-chevron-down"
            color="neutral"
            variant="ghost"
            size="sm"
            class="group -ms-2"
            :ui="{ trailingIcon: 'transition-transform duration-200 group-data-[state=open]:rotate-180' }"
          />

          <template #content>
            <UTextarea
              v-model="pasted"
              :placeholder="t('placeholders.pasteMarks')"
              :aria-label="t('assessment.import.paste')"
              :rows="4"
              class="w-full"
            />
          </template>
        </UCollapsible>

        <div v-auto-animate>
          <UAlert
            v-if="problem"
            key="problem"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />

          <div
            v-else-if="result && sections.length > 0"
            key="review"
            class="surface overflow-hidden"
          >
            <UAccordion
              v-model="openSections"
              :items="sections"
              type="multiple"
              :ui="{
                item: 'border-b border-default last:border-b-0',
                trigger: 'px-4 py-3 hover:bg-muted/35 transition-colors',
                body: 'px-4 pb-3 pt-0',
              }"
            >
              <template #leading="{ item }">
                <UIcon
                  :name="item.icon"
                  class="size-4 shrink-0"
                  :class="item.color"
                />
              </template>

              <template #default="{ item }">
                <span class="flex items-center justify-between gap-2 pe-2 text-sm font-medium text-highlighted">
                  <span>{{ item.label }}</span>

                  <UBadge
                    :label="String(item.count)"
                    :color="item.value === 'problems' ? 'warning' : 'success'"
                    variant="subtle"
                    size="sm"
                  />
                </span>
              </template>

              <template #body="{ item }">
                <ul
                  v-if="item.value === 'problems'"
                  class="max-h-48 divide-y divide-default overflow-y-auto text-sm"
                >
                  <li
                    v-for="entry in result.problems"
                    :key="`${entry.row}:${entry.text}`"
                    class="flex flex-wrap items-center gap-2 py-2"
                  >
                    <UBadge
                      :label="`${t('learners.import.columns.row')} ${entry.row}`"
                      color="neutral"
                      variant="subtle"
                      size="sm"
                    />

                    <UBadge
                      :label="problemColumn(entry)"
                      color="warning"
                      variant="subtle"
                      size="sm"
                    />

                    <span class="font-medium text-highlighted">{{ entry.text }}</span>

                    <span class="text-muted">{{ t(`assessment.import.reasons.${entry.reason}`, { max: maxScore }) }}</span>
                  </li>
                </ul>

                <ul
                  v-else
                  class="max-h-48 divide-y divide-default overflow-y-auto text-sm"
                >
                  <li
                    v-for="mark in result.marks"
                    :key="mark.learnerId"
                    class="flex items-center justify-between gap-3 py-2"
                  >
                    <span class="truncate text-highlighted">
                      {{ learnersById.get(mark.learnerId) ? learnerFullName(learnersById.get(mark.learnerId)!) : mark.learnerId }}
                    </span>

                    <span class="shrink-0 font-medium tabular-nums text-highlighted">
                      {{ formatScore(mark.score, locale, 2) }}
                    </span>
                  </li>
                </ul>
              </template>
            </UAccordion>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          :label="t('common.cancel')"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />

        <UButton
          :label="t('assessment.import.apply')"
          :disabled="!result || result.marks.length === 0"
          @click="apply"
        />
      </div>
    </template>
  </UModal>
</template>
