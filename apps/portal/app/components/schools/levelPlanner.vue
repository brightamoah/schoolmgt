<script lang="ts" setup>
import type {
  EducationStage,
  EducationSystem,
  LevelDraft,
  ProgrammeDraft,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import {
  educationStageSchema,
  stageStyles,
  suggestLevels,
  suggestProgrammes,
  systemStages,
} from "@athena/contracts";

const { system } = defineProps<{
  system: EducationSystem;
}>();

const stages = defineModel<EducationStage[]>("stages", { required: true });
const levels = defineModel<LevelDraft[]>("levels", { required: true });
const programmes = defineModel<ProgrammeDraft[]>("programmes", {
  default: () => [],
});

const { t } = useI18n();
const { stageName } = useSchoolForm();

/** Chosen naming style per stage; the first style is the default. */
const styles = ref<Partial<Record<EducationStage, string>>>({});
/** Editable rows per stage, so changing one stage's style keeps edits in the others. */
const rows = ref<Partial<Record<EducationStage, LevelDraft[]>>>({});

const offeredStages = computed<EducationStage[]>(() => system === "custom"
  ? [...educationStageSchema.options]
  : systemStages(system));

const stageItems = computed(() => offeredStages.value.map(stage => ({
  label: stageName(system, stage),
  value: stage,
})));

function styleItems(stage: EducationStage): SelectMenuItem[] {
  return stageStyles(system, stage).map((style) => {
    const first = style.levels[0]?.name ?? "";
    const last = style.levels.at(-1)?.name ?? "";
    return {
      label: style.levels.length > 1
        ? `${first} – ${last}`
        : first,
      value: style.key,
    };
  });
}

function defaultStyle(stage: EducationStage): string | undefined {
  return stageStyles(system, stage)[0]?.key;
}

function seed(stage: EducationStage) {
  rows.value[stage] = suggestLevels(system, [stage], styles.value);
}

const selectedStages = computed<EducationStage[]>(() =>
  educationStageSchema.options.filter(stage => stages.value.includes(stage)),
);

// A new system starts every stage again from its default style.
watch(() => system, () => {
  styles.value = {};
  rows.value = {};
  stages.value = stages.value.filter(stage => offeredStages.value.includes(stage));
  for (const stage of selectedStages.value) seed(stage);
}, { immediate: true });

// Ticking a stage adds its suggested levels; unticking removes them.
watch(selectedStages, (now, before = []) => {
  for (const stage of now) {
    if (!before.includes(stage) && !rows.value[stage]) seed(stage);
  }
  for (const stage of before) {
    if (!now.includes(stage)) delete rows.value[stage];
  }
});

function changeStyle(stage: EducationStage, key: string) {
  styles.value[stage] = key;
  seed(stage);
}

function addLevel(stage: EducationStage) {
  (rows.value[stage] ??= []).push({
    stage,
    code: "",
    name: "",
    age_from: null,
    age_to: null,
    external_exam: null,
  });
}

function moveLevel(stage: EducationStage, from: number, to: number) {
  rows.value[stage] = moveItem(rows.value[stage] ?? [], from, to);
}

/** Drafts have no id yet; the list needs a key that follows a level when it moves. */
const levelKeys = new WeakMap<LevelDraft, number>();
let nextLevelKey = 0;
function levelKey(level: LevelDraft): number {
  const draft = toRaw(level);
  if (!levelKeys.has(draft)) levelKeys.set(draft, nextLevelKey++);
  return levelKeys.get(draft)!;
}

function removeLevel(stage: EducationStage, index: number) {
  rows.value[stage]?.splice(index, 1);
}

watch([rows, selectedStages], () => {
  levels.value = selectedStages.value.flatMap(stage => rows.value[stage] ?? []);
}, { deep: true, immediate: true });

const check = computed(() => checkLevelDrafts(levels.value));

// Programmes: suggested for senior high in systems that stream (Ghana SHS electives, Nigeria SSS).
const programmeSuggestions = computed<ProgrammeDraft[]>(() => suggestProgrammes(system, selectedStages.value));
const chosenProgrammeCodes = ref<string[]>([]);

watch(programmeSuggestions, (suggestions) => {
  chosenProgrammeCodes.value = suggestions.map(programme => programme.code);
}, { immediate: true });

watch([chosenProgrammeCodes, programmeSuggestions], () => {
  programmes.value = programmeSuggestions.value.filter(programme =>
    chosenProgrammeCodes.value.includes(programme.code));
}, { immediate: true });

const programmeItems = computed(() => programmeSuggestions.value.map(programme => ({
  label: programme.name,
  value: programme.code,
})));

function examValue(level: LevelDraft): string {
  return level.external_exam ?? "";
}

function setExam(level: LevelDraft, value: string) {
  level.external_exam = value.trim() || null;
}
</script>

<template>
  <div class="space-y-8">
    <UFormField
      :label="t('settings.schools.planner.stages')"
      :description="t('settings.schools.planner.stagesHint')"
      name="stages"
    >
      <UCheckboxGroup
        v-model="stages"
        :items="stageItems"
        variant="card"
        orientation="horizontal"
        :ui="{ fieldset: 'flex-wrap gap-2', item: 'py-2.5' }"
        class="mt-1"
      />
    </UFormField>

    <div
      v-auto-animate
      class="space-y-6"
    >
      <AppEmpty
        v-if="selectedStages.length === 0"
        key="empty"
        size="sm"
        icon="i-lucide-layers"
        :title="t('settings.schools.planner.empty')"
        class="rounded-lg border border-dashed border-default py-8"
      />

      <section
        v-for="stage in selectedStages"
        :key="stage"
        class="space-y-3"
      >
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 class="text-base font-semibold text-highlighted">
              {{ stageName(system, stage) }}
            </h3>

            <p class="text-xs text-muted">
              {{ t("settings.schools.planner.count", rows[stage]?.length ?? 0) }}
            </p>
          </div>

          <USelectMenu
            v-if="styleItems(stage).length > 1"
            :model-value="styles[stage] ?? defaultStyle(stage)"
            :items="styleItems(stage)"
            value-key="value"
            :aria-label="t('settings.schools.planner.naming')"
            size="sm"
            class="w-full sm:w-64"
            @update:model-value="changeStyle(stage, String($event))"
          />
        </div>

        <FormSortableList
          class="surface divide-y divide-default overflow-hidden"
          @move="(from, to) => moveLevel(stage, from, to)"
        >
          <li
            v-for="(level, index) in rows[stage]"
            :key="levelKey(level)"
            data-sortable
            class="grid grid-cols-[auto_1fr_4.5rem_auto] items-center gap-1.5 px-2.5 py-2 sm:grid-cols-[auto_1fr_7rem_9rem_auto] sm:gap-2 sm:px-3"
          >
            <FormDragHandle
              :index="index"
              :count="rows[stage]?.length ?? 0"
              @move="(from, to) => moveLevel(stage, from, to)"
            />

            <UInput
              v-model="level.name"
              :placeholder="t('settings.schools.planner.name')"
              :aria-label="t('settings.schools.planner.name')"
              :maxlength="80"
              variant="ghost"
              class="w-full"
            />

            <UInput
              v-model="level.code"
              :placeholder="t('settings.schools.planner.code')"
              :aria-label="t('settings.schools.planner.code')"
              :maxlength="24"
              :color="check.duplicates.includes(level.code.trim().toUpperCase()) ? 'error' : 'primary'"
              :highlight="check.duplicates.includes(level.code.trim().toUpperCase())"
              variant="ghost"
              class="w-full uppercase"
            />

            <UInput
              :model-value="examValue(level)"
              :placeholder="t('settings.schools.planner.examPlaceholder')"
              :aria-label="t('settings.schools.planner.exam')"
              :maxlength="60"
              variant="ghost"
              class="hidden w-full sm:block"
              @update:model-value="setExam(level, String($event))"
            />

            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              size="sm"
              :aria-label="t('settings.schools.planner.removeLevel')"
              @click="removeLevel(stage, index)"
            />
          </li>

          <li class="px-3 py-1.5">
            <UButton
              :label="t('settings.schools.planner.addLevel')"
              icon="i-lucide-plus"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="addLevel(stage)"
            />
          </li>
        </FormSortableList>
      </section>

      <UAlert
        v-if="check.duplicates.length > 0"
        key="duplicates"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="t('settings.schools.planner.duplicateCode', { code: check.duplicates.join(', ') })"
      />

      <UFormField
        v-if="programmeItems.length > 0"
        key="programmes"
        :label="t('settings.schools.planner.programmes')"
        :description="t('settings.schools.planner.programmesHint')"
        name="programmes"
      >
        <UCheckboxGroup
          v-model="chosenProgrammeCodes"
          :items="programmeItems"
          orientation="horizontal"
          :ui="{ fieldset: 'flex-wrap gap-x-6 gap-y-2' }"
          class="mt-1"
        />
      </UFormField>
    </div>
  </div>
</template>
