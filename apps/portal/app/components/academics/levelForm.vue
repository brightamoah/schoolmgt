<script lang="ts" setup>
import type { EducationLevel, EducationStage, TeachingMode } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { BatchField, BatchValue } from "~/utils/batchRows";
import { educationStageSchema, systemStages, teachingModeSchema, usualTeachingMode } from "@athena/contracts";

const { institutionId, level = null, codes = [], exams = [] } = defineProps<{
  institutionId: string;
  level?: EducationLevel | null;
  /** Codes already used. */
  codes?: string[];
  /** Exams of the other levels. */
  exams?: (string | null)[];
}>();

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>("open", { default: false });

interface LevelState {
  code: string;
  name: string;
  ageFrom: number | null;
  ageTo: number | null;
  stage: EducationStage | typeof NOT_SET;
  teachingMode: TeachingMode | typeof NOT_SET;
  externalExam: string;
  isActive: boolean;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();
const { current } = useCurrentInstitution();
const { stageName } = useSchoolForm();

const stageItems = computed<SelectMenuItem[]>(() => {
  const system = current.value?.education_system ?? "custom";
  const offered: EducationStage[] = system === "custom"
    ? [...educationStageSchema.options]
    : systemStages(system);
  return [
    {
      label: t("academics.levels.noStage"),
      value: NOT_SET,
    },
    ...offered.map(stage => ({
      label: stageName(system, stage),
      value: stage,
    })),
  ];
});

function defaults(): LevelState {
  return {
    code: level?.code ?? "",
    name: level?.name ?? "",
    ageFrom: level?.age_from ?? null,
    ageTo: level?.age_to ?? null,
    stage: level?.stage ?? NOT_SET,
    teachingMode: level?.teaching_mode ?? NOT_SET,
    externalExam: level?.external_exam ?? "",
    isActive: level?.is_active ?? true,
  };
}

const state = reactive<LevelState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

async function submit() {
  if (!level || !(await confirmSave(level.name))) return;
  const body = {
    code: state.code,
    name: state.name,
    age_from: state.ageFrom,
    age_to: state.ageTo,
    stage: state.stage === NOT_SET
      ? null
      : state.stage,
    teaching_mode: state.teachingMode === NOT_SET
      ? null
      : state.teachingMode,
    external_exam: state.externalExam,
    is_active: state.isActive,
  };
  const result = await run(() =>
    $fetch<{ data: EducationLevel }>(`/api/academics/levels/${level.id}`, { method: "PUT", body }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}

const teachingItems = computed<SelectMenuItem[]>(() => {
  const usual = usualTeachingMode(state.stage === NOT_SET
    ? null
    : state.stage);
  return [
    {
      label: t("academics.levels.form.teachingUsual", {
        mode: t(`academics.teachingModes.${usual}`).toLowerCase(),
      }),
      value: NOT_SET,
    },
    ...teachingModeSchema.options.map(value => ({
      label: t(`academics.teachingModes.${value}`),
      value,
    })),
  ];
});

const examItems = computed<string[]>(() => mergeSuggestions(exams, examSuggestions(current.value?.education_system)));

const fields = computed<BatchField[]>(() => [
  {
    key: "code",
    label: t("academics.levels.form.code"),
    placeholder: t("placeholders.levelCode"),
    required: true,
    maxlength: 24,
    width: "8rem",
  },
  {
    key: "name",
    label: t("academics.levels.form.name"),
    placeholder: t("placeholders.levelName"),
    required: true,
    maxlength: 80,
  },
  {
    key: "stage",
    label: t("academics.levels.form.stage"),
    type: "select",
    items: stageItems.value,
    initial: NOT_SET,
    width: "13rem",
  },
  {
    key: "exam",
    type: "suggest",
    suggestions: examItems.value,
    label: t("academics.levels.form.exam"),
    placeholder: t("placeholders.externalExam"),
    maxlength: 60,
    width: "9rem",
  },
]);

async function addAll(rows: Record<string, BatchValue>[]) {
  const result = await run(() => $fetch<{ data: EducationLevel[] }>("/api/academics/levels", {
    method: "POST",
    body: {
      institution_id: institutionId,
      items: rows.map(row => ({
        code: row["code"],
        name: row["name"],
        stage: row["stage"] === NOT_SET
          ? null
          : row["stage"],
        external_exam: row["exam"],
      })),
    },
  }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}
</script>

<template>
  <FormBatchModal
    v-if="!level"
    v-model:open="open"
    :title="`${t('academics.levels.add')} · ${terms.levels}`"
    :draft="`levels:${institutionId}`"
    :fields="fields"
    :taken="codes"
    :pending="pending"
    @save="addAll"
  />

  <UModal
    v-else
    v-model:open="open"
    :title="`${t('academics.levels.edit')} · ${level.name}`"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <UFormField
            :label="t('academics.levels.form.code')"
            name="code"
            required
          >
            <UInput
              v-model="state.code"
              :placeholder="t('placeholders.levelCode')"
              :maxlength="24"
              required
              class="w-full uppercase"
            />
          </UFormField>

          <UFormField
            :label="t('academics.levels.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.levelName')"
              :maxlength="80"
              required
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="grid grid-cols-2 gap-4">
          <UFormField
            :label="t('academics.levels.form.ageFrom')"
            name="ageFrom"
          >
            <UInputNumber
              v-model="state.ageFrom"
              :placeholder="t('placeholders.ageFrom')"
              :min="0"
              :max="99"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.levels.form.ageTo')"
            name="ageTo"
          >
            <UInputNumber
              v-model="state.ageTo"
              :placeholder="t('placeholders.ageTo')"
              :min="state.ageFrom ?? 0"
              :max="99"
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('academics.levels.form.stage')"
            name="stage"
          >
            <USelectMenu
              v-model="state.stage"
              :items="stageItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.levels.form.exam')"
            name="externalExam"
          >
            <FormSuggestInput
              v-model="state.externalExam"
              :suggestions="examItems"
              :placeholder="t('placeholders.externalExam')"
              :maxlength="60"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('academics.levels.form.teaching')"
          name="teachingMode"
        >
          <USelectMenu
            v-model="state.teachingMode"
            :items="teachingItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <USwitch
          v-model="state.isActive"
          :label="t('academics.levels.form.active')"
          :description="t('academics.levels.form.activeHint')"
        />

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
