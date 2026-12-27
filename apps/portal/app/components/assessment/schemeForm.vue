<script lang="ts" setup>
import type { AssessmentSetup, GradeBand, GradingPreset, GradingScheme } from "@athena/contracts";
import { bandProblems, GRADING_PRESETS } from "@athena/contracts";

const { institutionId, scheme = null, preset = "custom" } = defineProps<{
  institutionId: string;
  /** The scheme to edit; `null` creates one from `preset`. */
  scheme?: GradingScheme | null;
  preset?: GradingPreset;
}>();

const emit = defineEmits<{
  saved: [setup: AssessmentSetup];
}>();

const open = defineModel<boolean>("open", { default: false });

type BandDraft = {
  key: number;
  grade: string;
  min: number;
  max: number;
  gradePoint: number | null;
  remark: string;
  pass: boolean;
};

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

let nextKey = 0;

function toDraft(band: GradeBand): BandDraft {
  return {
    key: nextKey++,
    grade: band.grade,
    min: band.min_score,
    max: band.max_score,
    gradePoint: band.grade_point,
    remark: band.remark ?? "",
    pass: band.is_pass,
  };
}

function initialBands(): GradeBand[] {
  if (scheme) return scheme.bands;
  if (preset !== "custom") return GRADING_PRESETS[preset].bands;
  return [
    {
      min_score: 50,
      max_score: 100,
      grade: "P",
      grade_point: null,
      remark: "Pass",
      is_pass: true,
    },
    {
      min_score: 0,
      max_score: 49,
      grade: "F",
      grade_point: null,
      remark: "Fail",
      is_pass: false,
    },
  ];
}

function initialName(): string {
  if (scheme) return scheme.name;
  return preset === "custom"
    ? ""
    : GRADING_PRESETS[preset].name;
}

const name = ref<string>(initialName());
const bands = ref<BandDraft[]>(initialBands().map(toDraft));

watch(open, (value) => {
  if (!value) return;
  name.value = initialName();
  bands.value = initialBands().map(toDraft);
});

const payload = computed<GradeBand[]>(() => bands.value.map(band => ({
  min_score: band.min,
  max_score: band.max,
  grade: band.grade.trim(),
  grade_point: band.gradePoint,
  remark: band.remark.trim() || null,
  is_pass: band.pass,
})));

const problems = computed(() => {
  const found = bandProblems(payload.value);
  const empty = payload.value.some(band => !band.grade);
  return [
    ...new Set([
      ...found.map(problem => problem.code),
      ...(empty
        ? ["empty_grade"]
        : []),
    ]),
  ];
});

const canSave = computed<boolean>(() => name.value.trim().length >= 2 && problems.value.length === 0 && bands.value.length >= 2);

function addBand() {
  bands.value = [
    ...bands.value,
    toDraft({
      min_score: 0,
      max_score: 0,
      grade: "",
      grade_point: null,
      remark: "",
      is_pass: true,
    }),
  ];
}

function removeBand(key: number) {
  bands.value = bands.value.filter(band => band.key !== key);
}

function sortRows() {
  bands.value = [...bands.value].sort((a, b) => b.min - a.min);
}

async function submit() {
  if (!canSave.value) return;
  if (scheme && !(await confirmSave(scheme.name))) return;
  const body = {
    institution_id: institutionId,
    name: name.value,
    bands: payload.value,
  };
  const result = await run(() => (scheme
    ? $fetch<{ data: AssessmentSetup }>(`/api/assessment/schemes/${scheme.id}`, { method: "PUT", body })
    : $fetch<{ data: AssessmentSetup }>("/api/assessment/schemes", {
        method: "POST",
        body: { ...body, preset },
      })));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="scheme ? t('assessment.settings.schemes.editTitle') : t('assessment.settings.schemes.createTitle')"
    :description="t('assessment.settings.schemes.formHint')"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <UForm
        :state="{ name, bands }"
        class="space-y-5"
        @submit="submit"
      >
        <UAlert
          v-if="scheme?.locked"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('assessment.settings.schemes.lockedHint')"
        />

        <UFormField
          :label="t('assessment.settings.schemes.name')"
          name="name"
          required
        >
          <UInput
            v-model="name"
            :placeholder="t('placeholders.schemeName')"
            :maxlength="80"
            class="w-full"
          />
        </UFormField>

        <div class="space-y-2">
          <div class="hidden grid-cols-[5rem_5rem_5rem_5rem_1fr_3rem_2rem] gap-2 px-1 text-xs font-medium text-muted sm:grid">
            <span>{{ t("assessment.settings.schemes.grade") }}</span>

            <span>{{ t("assessment.settings.schemes.min") }}</span>

            <span>{{ t("assessment.settings.schemes.max") }}</span>

            <span>{{ t("assessment.settings.schemes.point") }}</span>

            <span>{{ t("assessment.settings.schemes.remark") }}</span>

            <span>{{ t("assessment.settings.schemes.pass") }}</span>

            <span />
          </div>

          <ul
            v-auto-animate
            class="space-y-2"
          >
            <li
              v-for="band in bands"
              :key="band.key"
              class="grid grid-cols-2 items-center gap-2 rounded-lg border border-default p-3 sm:grid-cols-[5rem_5rem_5rem_5rem_1fr_3rem_2rem] sm:border-0 sm:p-0"
            >
              <UInput
                v-model="band.grade"
                :placeholder="t('placeholders.grade')"
                :maxlength="12"
                :aria-label="t('assessment.settings.schemes.grade')"
                size="sm"
              />

              <UInputNumber
                v-model="band.min"
                :placeholder="t('placeholders.bandMin')"
                :min="0"
                :max="100"
                :step="0.01"
                :increment="false"
                :decrement="false"
                :aria-label="t('assessment.settings.schemes.min')"
                size="sm"
              />

              <UInputNumber
                v-model="band.max"
                :placeholder="t('placeholders.bandMax')"
                :min="0"
                :max="100"
                :step="0.01"
                :increment="false"
                :decrement="false"
                :aria-label="t('assessment.settings.schemes.max')"
                size="sm"
              />

              <UInputNumber
                :model-value="band.gradePoint ?? undefined"
                :placeholder="t('placeholders.bandPoint')"
                :min="0"
                :max="99"
                :step="0.01"
                :increment="false"
                :decrement="false"
                :aria-label="t('assessment.settings.schemes.point')"
                size="sm"
                @update:model-value="band.gradePoint = $event ?? null"
              />

              <UInput
                v-model="band.remark"
                :placeholder="t('placeholders.bandRemark')"
                :maxlength="60"
                :aria-label="t('assessment.settings.schemes.remark')"
                size="sm"
                class="col-span-2 sm:col-span-1"
              />

              <USwitch
                v-model="band.pass"
                :aria-label="t('assessment.settings.schemes.pass')"
                size="sm"
              />

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="sm"
                :aria-label="t('common.delete')"
                :disabled="bands.length <= 2"
                @click="removeBand(band.key)"
              />
            </li>
          </ul>

          <div class="flex flex-wrap gap-2">
            <UButton
              :label="t('assessment.settings.schemes.addBand')"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              size="sm"
              :disabled="bands.length >= 20"
              @click="addBand"
            />

            <UButton
              :label="t('assessment.settings.schemes.sort')"
              icon="i-lucide-arrow-down-wide-narrow"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="sortRows"
            />
          </div>
        </div>

        <section
          v-if="problems.length === 0"
          class="space-y-2"
        >
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("assessment.settings.schemes.preview") }}
          </h3>

          <AssessmentGradeScale :bands="payload" />
        </section>

        <div v-auto-animate>
          <UAlert
            v-if="problems.length > 0"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="t('assessment.settings.schemes.problemsTitle')"
            :description="problems.map(code => t(`assessment.settings.schemes.problems.${code}`)).join(' ')"
          />
        </div>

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
            :disabled="!canSave"
          />
        </div>
      </UForm>
    </template>
  </USlideover>
</template>
