<script lang="ts" setup>
import type { EducationLevel, EducationStage, Institution, LevelDraft } from "@athena/contracts";
import { defaultStages } from "@athena/contracts";

const { institution } = defineProps<{
  institution: Institution;
}>();

const emit = defineEmits<{
  saved: [levels: EducationLevel[]];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

const stages = ref<EducationStage[]>([]);
const levels = ref<LevelDraft[]>([]);

watch(open, (value) => {
  if (!value) return;
  stages.value = institution.stages.length > 0
    ? [...institution.stages]
    : defaultStages(institution.education_system, institution.type);
}, { immediate: true });

const check = computed(() => checkLevelDrafts(levels.value));
const ready = computed<boolean>(() =>
  levels.value.length > 0 && check.value.complete && check.value.duplicates.length === 0);

async function save() {
  if (!ready.value) return;
  const result = await run(() => $fetch<{ data: EducationLevel[] }>("/api/academics/levels/template", {
    method: "POST",
    body: { institution_id: institution.id, levels: levels.value },
  }));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('academics.levels.setUpTitle', { levels: terms.levels.toLowerCase() })"
    :description="t('academics.levels.setUpDescription')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <SchoolsLevelPlanner
        v-if="open"
        v-model:stages="stages"
        v-model:levels="levels"
        :system="institution.education_system"
      />
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between gap-3">
        <p class="text-sm text-muted">
          {{ t("settings.schools.planner.count", levels.length) }}
        </p>

        <div class="flex gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            :label="t('academics.levels.setUpSave')"
            :loading="pending"
            :disabled="!ready"
            @click="save"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
