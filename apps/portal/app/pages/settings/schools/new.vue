<script lang="ts" setup>
import type {
  CreateInstitutionResponse,
  EducationSystem,
  InstitutionType,
  LevelDraft,
  ProgrammeDraft,
} from "@athena/contracts";
import type { StepperItem } from "@nuxt/ui";
import {
  defaultStages,
  defaultVocabulary,
  suggestCalendarStructure,
} from "@athena/contracts";

definePageMeta({
  middleware: ["auth", "permission"],
  permission: "settings.manage",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { isCompact } = useScreen();
const { refresh } = useCurrentInstitution();
const { run, pending } = useApiAction();
const { defaults, toBody, typeItems, systemItems } = useSchoolForm();

const state = ref(defaults(null));
const levels = ref<LevelDraft[]>([]);
const programmes = ref<ProgrammeDraft[]>([]);
const skipLevels = ref<boolean>(false);
const step = ref<number>(0);

/** Type and system decide the stages, wording and calendar a new school starts with. */
function applySuggestions(system: EducationSystem, type: InstitutionType) {
  const stages = defaultStages(system, type);
  const vocabulary = defaultVocabulary(system, type);
  state.value.stages = stages;
  state.value.levelTerm = vocabulary.level_term;
  state.value.groupTerm = vocabulary.group_term;
  state.value.subjectTerm = vocabulary.subject_term;
  state.value.calendarStructure = suggestCalendarStructure(system, type, stages);
  if (system === "ghana" && !state.value.currency) state.value.currency = "GHS";
  if (system === "ghana" && !state.value.countryCode) state.value.countryCode = "GH";
  if (system === "nigeria" && !state.value.currency) state.value.currency = "NGN";
  if (system === "nigeria" && !state.value.countryCode) state.value.countryCode = "NG";
}

applySuggestions(state.value.system, state.value.type);
watch(() => [state.value.system, state.value.type] as const, ([system, type]) => applySuggestions(system, type));

// Ghanaian SHS only (no basic stages) runs semesters; keep the calendar in step with the stages.
watch(() => state.value.stages, (stages) => {
  state.value.calendarStructure = suggestCalendarStructure(state.value.system, state.value.type, stages);
});

const steps = computed<StepperItem[]>(() => ([
  "school",
  "levels",
  "wording",
  "details",
] as const).map(key => ({
  title: t(`settings.schools.wizard.steps.${key}.title`),
  description: t(`settings.schools.wizard.steps.${key}.description`),
  value: key,
})));

const levelCheck = computed(() => checkLevelDrafts(levels.value));

const canContinue = computed<boolean>(() => {
  switch (step.value) {
    case 0:
      return state.value.name.trim().length >= 2 && state.value.code.trim().length > 0;
    case 1:
      return skipLevels.value || (levelCheck.value.complete && levelCheck.value.duplicates.length === 0);
    case 3:
      return Boolean(state.value.currency && state.value.timezone);
    default:
      return true;
  }
});

const isLast = computed<boolean>(() => step.value === steps.value.length - 1);

const summary = computed<string>(() => t("settings.schools.wizard.summary", {
  levels: skipLevels.value
    ? 0
    : levels.value.length,
  programmes: skipLevels.value
    ? 0
    : programmes.value.length,
}));

async function create() {
  const result = await run(() => $fetch<CreateInstitutionResponse>("/api/admin/institutions", {
    method: "POST",
    body: {
      ...toBody(state.value),
      levels: skipLevels.value
        ? []
        : levels.value,
      programmes: skipLevels.value
        ? []
        : programmes.value,
    },
  }));
  if (!result) return;

  await refresh();
  await navigateTo(localePath("/settings/schools"));
}

function next() {
  if (!canContinue.value) return;
  if (isLast.value) void create();
  else step.value++;
}
</script>

<template>
  <div class="space-y-6">
    <UPageCard
      :title="t('settings.schools.wizard.title')"
      :description="t('settings.schools.wizard.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        :label="t('settings.schools.wizard.cancel')"
        :to="localePath('/settings/schools')"
        color="neutral"
        variant="ghost"
        class="w-fit lg:ms-auto"
      />
    </UPageCard>

    <UStepper
      v-model="step"
      :items="steps"
      :orientation="isCompact ? 'vertical' : 'horizontal'"
      :linear="true"
      size="sm"
      class="w-full"
    />

    <UPageCard variant="subtle">
      <UForm
        :state="state"
        class="space-y-8"
        @submit="next"
      >
        <div
          v-auto-animate
          class="min-h-80"
        >
          <section
            v-if="step === 0"
            key="school"
            class="space-y-6"
          >
            <div class="grid gap-4 sm:grid-cols-[1fr_12rem]">
              <UFormField
                :label="t('settings.schools.form.name')"
                name="name"
                required
              >
                <UInput
                  v-model="state.name"
                  :placeholder="t('placeholders.schoolName')"
                  :minlength="2"
                  :maxlength="160"
                  autofocus
                  class="w-full"
                />
              </UFormField>

              <UFormField
                :label="t('settings.schools.form.code')"
                name="code"
                required
              >
                <UInput
                  v-model="state.code"
                  :placeholder="t('placeholders.schoolCode')"
                  :maxlength="24"
                  class="w-full uppercase"
                />
              </UFormField>
            </div>

            <UFormField
              :label="t('settings.schools.form.type')"
              :description="t('settings.schools.form.typeHint')"
              name="type"
              required
            >
              <USelectMenu
                v-model="state.type"
                :items="typeItems"
                value-key="value"
                class="w-full sm:w-96"
              />
            </UFormField>

            <UFormField
              :label="t('settings.schools.form.system')"
              :description="t('settings.schools.form.systemHint')"
              name="system"
              required
            >
              <URadioGroup
                v-model="state.system"
                :items="systemItems"
                variant="card"
                :ui="{ fieldset: 'grid gap-2 sm:grid-cols-2' }"
                class="mt-1"
              />
            </UFormField>
          </section>

          <section
            v-else-if="step === 1"
            key="levels"
            class="space-y-6"
          >
            <USwitch
              v-model="skipLevels"
              :label="t('settings.schools.planner.later')"
              :description="t('settings.schools.planner.laterHint')"
            />

            <SchoolsLevelPlanner
              v-if="!skipLevels"
              v-model:stages="state.stages"
              v-model:levels="levels"
              v-model:programmes="programmes"
              :system="state.system"
            />
          </section>

          <section
            v-else-if="step === 2"
            key="wording"
          >
            <SchoolsWordingFields v-model:state="state" />
          </section>

          <section
            v-else
            key="details"
            class="space-y-8"
          >
            <fieldset class="space-y-4">
              <legend class="mb-3 text-base font-semibold text-highlighted">
                {{ t("settings.schools.sections.profile") }}
              </legend>

              <SchoolsProfileFields v-model:state="state" />
            </fieldset>

            <SchoolsContactFields v-model:state="state" />
          </section>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-5">
          <p class="text-sm text-muted">
            {{ summary }}
          </p>

          <div class="flex gap-2">
            <UButton
              v-if="step > 0"
              :label="t('settings.schools.wizard.back')"
              icon="i-lucide-arrow-left"
              color="neutral"
              variant="ghost"
              @click="step--"
            />

            <UButton
              type="submit"
              :label="isLast ? t('settings.schools.wizard.create') : t('settings.schools.wizard.next')"
              :trailing-icon="isLast ? undefined : 'i-lucide-arrow-right'"
              :loading="pending"
              :disabled="!canContinue"
            />
          </div>
        </div>
      </UForm>
    </UPageCard>
  </div>
</template>
