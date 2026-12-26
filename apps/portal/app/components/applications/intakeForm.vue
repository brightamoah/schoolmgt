<script lang="ts" setup>
import type { AcademicYear, EducationLevel, Institution, Intake, IntakeStatus } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { intakeStatusSchema } from "@athena/contracts";

const { institution, years, levels, intake = null } = defineProps<{
  institution: Institution;
  years: AcademicYear[];
  levels: EducationLevel[];
  intake?: Intake | null;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

type State = {
  name: string;
  yearId: string | undefined;
  status: IntakeStatus;
  opensOn: string;
  closesOn: string;
  instructions: string;
  levelIds: string[];
  seats: Record<string, number | null>;
};

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

function defaults(): State {
  return {
    name: intake?.name ?? "",
    yearId: intake?.academic_year_id ?? (years.find(item => item.status === "planned") ?? years[0])?.id,
    status: intake?.status ?? "draft",
    opensOn: intake?.opens_on ?? "",
    closesOn: intake?.closes_on ?? "",
    instructions: intake?.instructions ?? "",
    levelIds: intake?.levels.map(item => item.level_id) ?? [],
    seats: Object.fromEntries(intake?.levels.map(item => [item.level_id, item.seats]) ?? []),
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const yearItems = computed<SelectMenuItem[]>(() => years.map(item => ({ label: item.name, value: item.id })));
const statusItems = computed(() => intakeStatusSchema.options.map(value => ({
  label: t(`applications.intakes.statuses.${value}`),
  description: t(`applications.intakes.statusHints.${value}`),
  value,
})));
const levelItems = computed<SelectMenuItem[]>(() => levels.map(item => ({ label: item.name, value: item.id })));
const chosen = computed<EducationLevel[]>(() => levels.filter(item => state.levelIds.includes(item.id)));
const canSubmit = computed<boolean>(() => Boolean(
  state.name.trim().length >= 2 && state.yearId && state.opensOn && state.closesOn
  && state.closesOn >= state.opensOn && chosen.value.length > 0,
));

async function submit() {
  if (!canSubmit.value) return;
  if (intake && !(await confirmSave(intake.name))) return;
  const body = {
    institution_id: institution.id,
    academic_year_id: state.yearId,
    name: state.name,
    status: state.status,
    opens_on: state.opensOn,
    closes_on: state.closesOn,
    instructions: state.instructions,
    levels: chosen.value.map(item => ({ level_id: item.id, seats: state.seats[item.id] ?? null })),
  };
  const result = await run(() => intake
    ? $fetch<{ data: Intake }>(`/api/applications/intakes/${intake.id}`, { method: "PUT", body })
    : $fetch<{ data: Intake }>("/api/applications/intakes", { method: "POST", body }));
  if (result) {
    open.value = false;
    emit("saved");
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="intake ? t('applications.intakes.edit') : t('applications.intakes.create')"
    :description="t('applications.intakes.formDescription')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('common.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :maxlength="80"
              :placeholder="t('applications.intakes.namePlaceholder')"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('applications.intakes.year')"
            name="yearId"
            required
          >
            <USelectMenu
              v-model="state.yearId"
              :placeholder="t('placeholders.choose')"
              :items="yearItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('applications.intakes.opens')"
            name="opensOn"
            required
          >
            <FormDatePicker
              v-model="state.opensOn"
              :aria-label="t('applications.intakes.opens')"
            />
          </UFormField>

          <UFormField
            :label="t('applications.intakes.closes')"
            name="closesOn"
            required
          >
            <FormDatePicker
              v-model="state.closesOn"
              :min="state.opensOn || undefined"
              :aria-label="t('applications.intakes.closes')"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('common.status')"
          name="status"
          required
        >
          <URadioGroup
            v-model="state.status"
            :items="statusItems"
          />
        </UFormField>

        <UFormField
          :label="terms.levels"
          :description="t('applications.intakes.levelsHint')"
          name="levelIds"
          required
        >
          <USelectMenu
            v-model="state.levelIds"
            :placeholder="t('placeholders.choose')"
            :items="levelItems"
            value-key="value"
            multiple
            class="w-full"
          />
        </UFormField>

        <ul
          v-if="chosen.length > 0"
          v-auto-animate
          class="divide-y divide-default border-y border-default"
        >
          <li
            v-for="level in chosen"
            :key="level.id"
            class="flex items-center justify-between gap-4 py-2 text-sm"
          >
            <span class="text-highlighted">{{ level.name }}</span>

            <UInputNumber
              :model-value="state.seats[level.id] ?? null"
              :min="1"
              :max="100000"
              :placeholder="t('applications.intakes.noLimit')"
              :aria-label="t('applications.intakes.seatsFor', { level: level.name })"
              class="w-36"
              @update:model-value="state.seats[level.id] = $event || null"
            />
          </li>
        </ul>

        <UFormField
          :label="t('applications.intakes.instructions')"
          :description="t('applications.intakes.instructionsHint')"
          name="instructions"
        >
          <UTextarea
            v-model="state.instructions"
            :placeholder="t('placeholders.intakeInstructions')"
            :maxlength="2000"
            :rows="3"
            class="w-full"
          />
        </UFormField>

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
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
