<script lang="ts" setup>
import type { SheetTable } from "~/utils/sheetTable";
import type { FileSheet } from "~/utils/workbook";
import { LEARNER_IMPORT_LIMIT } from "@athena/contracts";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "learners.manage",
  pageTitle: "learners.import.title",
  pageDescription: "learners.import.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const { current, institutionId, classes, houses, loading, error: loadError, refresh } = useLearnerSetup();
const { learnerTemplate, download } = useLearnerSheet();

const file = ref<File | null>(null);
const pasted = ref<string>("");
const fileName = ref<string>("");
const table = shallowRef<SheetTable | null>(null);
const problem = ref<string>("");
const reading = ref<boolean>(false);

function clear() {
  table.value = null;
  fileName.value = "";
  file.value = null;
  pasted.value = "";
  problem.value = "";
}

function open(sheets: FileSheet[], name: string) {
  const found = templateTable(sheets, "learners") ?? firstTable(sheets);
  const count = found?.lines.length ?? 0;
  if (!found || count === 0) {
    problem.value = t("learners.import.problems.empty");
    return;
  }
  if (count > LEARNER_IMPORT_LIMIT) {
    problem.value = t("learners.import.problems.tooMany", { count, limit: LEARNER_IMPORT_LIMIT });
    return;
  }
  table.value = found;
  fileName.value = name;
  problem.value = "";
}

watch(file, async (chosen) => {
  if (!chosen) return;
  reading.value = true;
  try {
    open(await readSheetFile(chosen), chosen.name);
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

function readPasted() {
  open([
    {
      name: "",
      rows: parseCells(pasted.value),
    },
  ], t("learners.import.pastedName"));
}

function downloadTemplate() {
  return download(learnerTemplate({
    classes: {
      values: classes.value.map(item => item.name),
    },
    houses: {
      values: houses.value.map(house => house.name),
    },
    capacity: 1000,
  }), t("learners.import.templateName"));
}

watch(institutionId, clear);
</script>

<template>
  <div class="space-y-6">
    <LearnersSectionTabs />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="loadError"
        key="error"
        :title="t('learners.import.loadError')"
        :error="loadError"
        @retry="refresh"
      />

      <AppEmpty
        v-else-if="!current"
        key="no-school"
        icon="i-lucide-school"
        :title="t('academics.noSchool.title')"
        :description="t('academics.noSchool.description')"
        class="surface py-16"
      />

      <div
        v-else-if="!table"
        key="file"
        class="mx-auto max-w-3xl"
      >
        <section class="surface divide-y divide-default">
          <div class="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <p class="max-w-xl text-sm text-muted">
              {{ t("learners.import.intro") }}
            </p>

            <UButton
              :label="t('learners.import.template')"
              icon="i-lucide-download"
              color="neutral"
              variant="outline"
              @click="downloadTemplate"
            />
          </div>

          <div class="space-y-4 p-5 sm:p-6">
            <FormFileDropzone
              v-model="file"
              accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              :label="t('learners.import.drop')"
              :description="t('learners.import.dropHelp')"
              :disabled="reading"
            />

            <UCollapsible class="space-y-3">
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
                <div class="space-y-3 pt-1">
                  <UTextarea
                    v-model="pasted"
                    :rows="4"
                    :placeholder="t('learners.import.pastePlaceholder')"
                    :aria-label="t('learners.import.paste')"
                    class="w-full"
                  />

                  <UButton
                    :label="t('learners.import.readPasted')"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    :disabled="!pasted.trim()"
                    @click="readPasted"
                  />
                </div>
              </template>
            </UCollapsible>

            <UAlert
              v-if="problem"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="problem"
            />
          </div>
        </section>
      </div>

      <LearnersImportTable
        v-else
        key="review"
        :table="table"
        :file-name="fileName"
        @restart="clear"
      />
    </div>
  </div>
</template>
