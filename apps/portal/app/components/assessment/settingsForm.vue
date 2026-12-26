<script lang="ts" setup>
import type { AssessmentSetup, EducationLevel } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

const { institutionId, setup, levels } = defineProps<{
  institutionId: string;
  setup: AssessmentSetup;
  levels: EducationLevel[];
}>();

const emit = defineEmits<{
  saved: [setup: AssessmentSetup];
}>();

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

const NONE = "__none__";

const state = reactive<{ defaultSchemeId: string; showPositions: boolean }>({
  defaultSchemeId: setup.default_scheme_id ?? NONE,
  showPositions: setup.show_positions,
});

watch(() => setup, (value) => {
  state.defaultSchemeId = value.default_scheme_id ?? NONE;
  state.showPositions = value.show_positions;
});

function toSchemeId(value: string): string | null {
  return value && value !== NONE
    ? value
    : null;
}

const changed = computed<boolean>(() =>
  toSchemeId(state.defaultSchemeId) !== setup.default_scheme_id || state.showPositions !== setup.show_positions);

const activeSchemes = computed(() => setup.schemes.filter(scheme => scheme.status === "active"));

const defaultItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.settings.grading.noScheme"),
    value: NONE,
  },
  ...activeSchemes.value.map(scheme => ({ label: scheme.name, value: scheme.id })),
]);

const levelItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("assessment.settings.grading.followSchool"),
    value: NONE,
  },
  ...activeSchemes.value.map(scheme => ({ label: scheme.name, value: scheme.id })),
]);

function levelScheme(levelId: string): string {
  return setup.level_schemes.find(link => link.level_id === levelId)?.scheme_id ?? NONE;
}

async function save() {
  if (!(await confirmSave())) return;
  const result = await run(() => $fetch<{ data: AssessmentSetup }>("/api/assessment/settings", {
    method: "PUT",
    body: {
      institution_id: institutionId,
      default_scheme_id: toSchemeId(state.defaultSchemeId),
      show_positions: state.showPositions,
    },
  }));
  if (result) emit("saved", result.data);
}

async function setLevel(levelId: string, value: unknown) {
  if (value === levelScheme(levelId)) return;
  if (!(await confirmSave(levels.find(level => level.id === levelId)?.name))) return;
  const result = await run(() => $fetch<{ data: AssessmentSetup }>("/api/assessment/level-schemes", {
    method: "PUT",
    body: {
      institution_id: institutionId,
      level_id: levelId,
      scheme_id: typeof value === "string"
        ? toSchemeId(value)
        : null,
    },
  }));
  if (result) emit("saved", result.data);
}

useUnsavedChanges(() => changed.value);
</script>

<template>
  <div class="space-y-4">
    <UPageCard
      :title="t('assessment.settings.grading.title')"
      :description="t('assessment.settings.grading.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        :label="t('common.save')"
        :loading="pending"
        :disabled="!changed"
        class="w-fit lg:ms-auto"
        @click="save"
      />
    </UPageCard>

    <UPageCard
      variant="subtle"
      :ui="{ container: 'divide-y divide-default gap-0 p-0 sm:p-0' }"
    >
      <UFormField
        :label="t('assessment.settings.grading.defaultScheme')"
        :description="t('assessment.settings.grading.defaultSchemeHint')"
        name="defaultSchemeId"
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
        :ui="{ container: 'w-full sm:max-w-xs' }"
      >
        <USelectMenu
          v-model="state.defaultSchemeId"
          :items="defaultItems"
          value-key="value"
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('assessment.settings.grading.showPositions')"
        :description="t('assessment.settings.grading.showPositionsHint')"
        name="showPositions"
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
      >
        <USwitch
          v-model="state.showPositions"
          :aria-label="t('assessment.settings.grading.showPositions')"
        />
      </UFormField>

      <div class="space-y-3 p-5">
        <div>
          <p class="text-sm font-medium text-highlighted">
            {{ t("assessment.settings.grading.levelSchemes", { levels: terms.levels.toLowerCase() }) }}
          </p>

          <p class="text-sm text-muted">
            {{ t("assessment.settings.grading.levelSchemesHint") }}
          </p>
        </div>

        <p
          v-if="levels.length === 0"
          class="text-sm text-muted"
        >
          {{ t("assessment.settings.grading.noLevels", { levels: terms.levels.toLowerCase() }) }}
        </p>

        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="level in levels"
            :key="level.id"
            class="flex flex-wrap items-center justify-between gap-3 py-2"
          >
            <span class="text-sm text-highlighted">{{ level.name }}</span>

            <USelectMenu
              :model-value="levelScheme(level.id)"
              :items="levelItems"
              value-key="value"
              :aria-label="level.name"
              :disabled="pending"
              size="sm"
              class="w-full sm:w-64"
              @update:model-value="setLevel(level.id, $event)"
            />
          </li>
        </ul>
      </div>
    </UPageCard>
  </div>
</template>
