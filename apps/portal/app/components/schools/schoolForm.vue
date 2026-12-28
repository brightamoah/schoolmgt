<script lang="ts" setup>
import type { EducationStage, Institution } from "@athena/contracts";
import { educationStageSchema, systemStages } from "@athena/contracts";

const { institution } = defineProps<{
  /** The school being edited. New schools go through the setup wizard instead. */
  institution: Institution | null;
}>();

const emit = defineEmits<{
  saved: [institution: Institution];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();
const { defaults, toBody, typeItems, statusItems, systemItems, stageName } = useSchoolForm();

const state = ref(defaults(institution));

watch(open, (value) => {
  if (value) state.value = defaults(institution);
}, { immediate: true });

const stageItems = computed(() => {
  const offered: EducationStage[] = state.value.system === "custom"
    ? [...educationStageSchema.options]
    : systemStages(state.value.system);
  return offered.map(stage => ({
    label: stageName(state.value.system, stage),
    value: stage,
  }));
});

async function submit() {
  if (!institution) return;
  if (!(await confirmSave(institution.name))) return;
  const id = institution.id;
  const result = await run(() => $fetch<{ data: Institution }>(`/api/admin/institutions/${id}`, {
    method: "PUT",
    body: toBody(state.value),
  }));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('settings.schools.edit')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <UForm
        id="school-form"
        :state="state"
        class="space-y-10"
        @submit="submit"
      >
        <fieldset class="space-y-4">
          <legend class="mb-3 font-semibold text-highlighted text-sm">
            {{ t("settings.schools.sections.identity") }}
          </legend>

          <div class="gap-4 grid sm:grid-cols-[1fr_10rem]">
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
                required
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
                required
                class="w-full uppercase"
              />
            </UFormField>
          </div>

          <div class="gap-4 grid sm:grid-cols-2">
            <UFormField
              :label="t('settings.schools.form.type')"
              name="type"
              required
            >
              <USelectMenu
                v-model="state.type"
                :items="typeItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField
              :label="t('settings.schools.form.status')"
              name="status"
              required
            >
              <USelectMenu
                v-model="state.status"
                :items="statusItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>
          </div>
        </fieldset>

        <fieldset class="space-y-4">
          <legend class="mb-3 font-semibold text-highlighted text-sm">
            {{ t("settings.schools.sections.system") }}
          </legend>

          <UFormField
            :label="t('settings.schools.form.system')"
            :description="t('settings.schools.form.systemHint')"
            name="system"
            required
            class="w-full"
          >
            <USelectMenu
              v-model="state.system"
              :items="systemItems"
              value-key="value"
              class="w-full sm:w-72"
              :ui="{
                content: 'w-full',
              }"
            />
          </UFormField>

          <UFormField
            :label="t('settings.schools.planner.stages')"
            name="stages"
          >
            <UCheckboxGroup
              v-model="state.stages"
              :items="stageItems"
              orientation="horizontal"
              :ui="{ fieldset: 'flex-wrap gap-x-5 gap-y-2' }"
              class="mt-1"
            />
          </UFormField>
        </fieldset>

        <fieldset>
          <legend class="mb-3 font-semibold text-highlighted text-sm">
            {{ t("settings.schools.sections.wording") }}
          </legend>

          <SchoolsWordingFields v-model:state="state" />
        </fieldset>

        <fieldset class="space-y-4">
          <legend class="mb-3 font-semibold text-highlighted text-sm">
            {{ t("settings.schools.sections.profile") }}
          </legend>

          <SchoolsProfileFields v-model:state="state" />
        </fieldset>

        <SchoolsContactFields v-model:state="state" />
      </UForm>
    </template>

    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton
          :label="t('common.cancel')"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />

        <UButton
          type="submit"
          form="school-form"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!state.currency"
        />
      </div>
    </template>
  </USlideover>
</template>
