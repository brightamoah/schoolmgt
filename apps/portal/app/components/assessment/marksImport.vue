<script lang="ts" setup>
import type { SheetLearner } from "@athena/contracts";
import type { ImportedMark } from "~/utils/markSheet";

const { learners, maxScore, title } = defineProps<{
  learners: SheetLearner[];
  maxScore: number;
  /** Names the downloaded list. */
  title: string;
}>();
const emit = defineEmits<{ imported: [marks: ImportedMark[]] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const file = ref<File | null>(null);
const rows = shallowRef<string[][]>([]);
const pasted = ref<string>("");
const unreadable = ref<string>("");

function clear() {
  file.value = null;
  rows.value = [];
  pasted.value = "";
  unreadable.value = "";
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

const result = computed(() => (rows.value.length > 0
  ? readMarks(rows.value, learners, maxScore)
  : null));
const problem = computed<string>(() => unreadable.value
  || (rows.value.length > 0 && !result.value
    ? t("assessment.import.noMatch")
    : ""));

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
      <div class="space-y-5">
        <UButton
          :label="t('assessment.import.download')"
          icon="i-lucide-file-down"
          color="neutral"
          variant="outline"
          @click="downloadList"
        />

        <UFileUpload
          v-model="file"
          accept=".xlsx,.csv,.txt"
          icon="i-lucide-file-spreadsheet"
          :label="t('assessment.import.file')"
          class="min-h-28 w-full"
        />

        <UFormField :label="t('assessment.import.paste')">
          <UTextarea
            v-model="pasted"
            :placeholder="t('placeholders.pasteMarks')"
            :rows="4"
            class="w-full"
          />
        </UFormField>

        <div
          v-auto-animate
          class="space-y-3"
        >
          <UAlert
            v-if="problem"
            key="problem"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />

          <template v-else-if="result">
            <p
              key="ready"
              class="flex items-center gap-2 text-sm font-medium text-highlighted"
            >
              <UIcon
                name="i-lucide-check"
                class="size-4 text-success"
              />
              {{ t("assessment.import.ready", { count: result.marks.length }, result.marks.length) }}
            </p>

            <div
              v-if="result.problems.length > 0"
              key="skipped"
              class="space-y-1.5 text-sm"
            >
              <p class="font-medium text-warning">
                {{ t("assessment.import.skipped", { count: result.problems.length }, result.problems.length) }}
              </p>

              <ul class="max-h-40 space-y-1 overflow-y-auto text-muted">
                <li
                  v-for="item in result.problems"
                  :key="item.row"
                >
                  {{ t("assessment.import.line", { row: item.row, text: item.text }) }} {{ t(`assessment.import.reasons.${item.reason}`, { max: maxScore }) }}
                </li>
              </ul>
            </div>
          </template>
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
