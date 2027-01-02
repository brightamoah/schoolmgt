<script lang="ts" setup>
import type { GuardianRelationship, LearnerSex, LevelTerm, Residency, SubmitApplicationInput } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { guardianRelationshipSchema } from "@athena/contracts";

type IntakeOption = {
  id: string;
  label: string;
  country: string | null;
  levelTerm: LevelTerm;
  levels: { level_id: string; level_name: string }[];
};

const { intakes, submitLabel, pending = false } = defineProps<{
  intakes: IntakeOption[];
  submitLabel: string;
  pending?: boolean;
}>();

const emit = defineEmits<{ submit: [input: SubmitApplicationInput] }>();

type State = {
  intakeId: string | undefined;
  levelId: string | undefined;
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  sex: LearnerSex | undefined;
  residency: Residency;
  previousSchool: string;
  relationship: GuardianRelationship;
  guardianFirstName: string;
  guardianLastName: string;
  phone: string;
  email: string;
  occupation: string;
  address: string;
  message: string;
};

const { t } = useI18n();

const state = reactive<State>({
  intakeId: intakes[0]?.id,
  levelId: undefined,
  firstName: "",
  middleName: "",
  lastName: "",
  dateOfBirth: "",
  sex: undefined,
  residency: "day",
  previousSchool: "",
  relationship: "mother",
  guardianFirstName: "",
  guardianLastName: "",
  phone: "",
  email: "",
  occupation: "",
  address: "",
  message: "",
});

const intake = computed<IntakeOption | undefined>(() => intakes.find(item => item.id === state.intakeId));
const intakeItems = computed<SelectMenuItem[]>(() => intakes.map(item => ({ label: item.label, value: item.id })));
const levelItems = computed<SelectMenuItem[]>(() =>
  (intake.value?.levels ?? []).map(item => ({ label: item.level_name, value: item.level_id })));
watch(intake, (value) => {
  if (!value?.levels.some(item => item.level_id === state.levelId)) {
    state.levelId = value?.levels.length === 1
      ? value.levels[0]!.level_id
      : undefined;
  }
}, { immediate: true });

const sexItems = computed(() => [
  {
    label: t("learners.sex.female"),
    value: "female",
  },
  {
    label: t("learners.sex.male"),
    value: "male",
  },
]);
const residencyItems = computed(() => [
  {
    label: t("applications.form.day"),
    value: "day",
  },
  {
    label: t("applications.form.boarding"),
    value: "boarding",
  },
]);
const relationshipItems = computed<SelectMenuItem[]>(() =>
  guardianRelationshipSchema.options.map(value => ({
    label: t(`learners.relationships.${value}`),
    value,
  })));

const canSubmit = computed<boolean>(() => Boolean(
  state.intakeId && state.levelId && state.firstName.trim() && state.lastName.trim() && state.dateOfBirth
  && state.guardianFirstName.trim() && state.guardianLastName.trim() && state.phone.trim(),
));

function submit() {
  if (!canSubmit.value || pending) return;
  emit("submit", {
    intake_id: state.intakeId!,
    level_id: state.levelId!,
    first_name: state.firstName,
    middle_name: state.middleName,
    last_name: state.lastName,
    date_of_birth: state.dateOfBirth,
    sex: state.sex ?? null,
    nationality: intake.value?.country ?? null,
    residency: state.residency,
    previous_school: state.previousSchool,
    relationship: state.relationship,
    guardian: {
      first_name: state.guardianFirstName,
      last_name: state.guardianLastName,
      phone: state.phone,
      email: state.email,
      occupation: state.occupation,
      address: state.address,
      phone_country: intake.value?.country ?? null,
    },
    message: state.message,
  });
}
</script>

<template>
  <UForm
    :state="state"
    class="min-w-0 space-y-7"
    @submit="submit"
  >
    <section class="min-w-0 space-y-4">
      <div class="flex items-center gap-2.5">
        <span class="text-xs font-semibold tabular-nums text-primary">01</span>

        <h2 class="text-base font-semibold text-highlighted">
          {{ t("applications.form.sections.place") }}
        </h2>
      </div>

      <div class="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <UFormField
          :label="t('applications.form.intake')"
          name="intakeId"
          required
          class="min-w-0"
        >
          <USelectMenu
            v-model="state.intakeId"
            :placeholder="t('placeholders.choose')"
            :items="intakeItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t(`academics.vocab.level.${intake?.levelTerm ?? 'grade'}.one`)"
          name="levelId"
          required
          class="min-w-0"
        >
          <USelectMenu
            v-model="state.levelId"
            :placeholder="t('placeholders.choose')"
            :items="levelItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.form.residency')"
          name="residency"
          required
          class="min-w-0 sm:col-span-2"
        >
          <URadioGroup
            v-model="state.residency"
            :items="residencyItems"
            variant="card"
            size="sm"
            :ui="{ fieldset: 'grid grid-cols-2 gap-2.5 sm:max-w-sm' }"
          />
        </UFormField>
      </div>
    </section>

    <section class="min-w-0 space-y-4 border-t border-default pt-7">
      <div class="flex items-center gap-2.5">
        <span class="text-xs font-semibold tabular-nums text-primary">02</span>

        <h2 class="text-base font-semibold text-highlighted">
          {{ t("applications.form.sections.child") }}
        </h2>
      </div>

      <div class="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <UFormField
          :label="t('learners.form.firstName')"
          name="firstName"
          required
          class="min-w-0"
        >
          <UInput
            v-model="state.firstName"
            :placeholder="t('placeholders.firstName')"
            :maxlength="80"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('learners.form.lastName')"
          name="lastName"
          required
          class="min-w-0"
        >
          <UInput
            v-model="state.lastName"
            :placeholder="t('placeholders.lastName')"
            :maxlength="80"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('learners.form.middleName')"
          name="middleName"
          class="min-w-0"
        >
          <UInput
            v-model="state.middleName"
            :placeholder="t('placeholders.middleName')"
            :maxlength="120"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('learners.form.dateOfBirth')"
          name="dateOfBirth"
          required
          class="min-w-0"
        >
          <FormDatePicker
            v-model="state.dateOfBirth"
            :aria-label="t('learners.form.dateOfBirth')"
          />
        </UFormField>

        <UFormField
          :label="t('learners.form.sex')"
          name="sex"
          class="min-w-0"
        >
          <URadioGroup
            v-model="state.sex"
            :items="sexItems"
            variant="card"
            size="sm"
            :ui="{ fieldset: 'grid grid-cols-2 gap-2.5' }"
          />
        </UFormField>

        <UFormField
          :label="t('learners.form.previousSchool')"
          name="previousSchool"
          class="min-w-0"
        >
          <UInput
            v-model="state.previousSchool"
            :placeholder="t('placeholders.previousSchool')"
            :maxlength="160"
            class="w-full"
          />
        </UFormField>
      </div>
    </section>

    <section class="min-w-0 space-y-4 border-t border-default pt-7">
      <div class="flex items-center gap-2.5">
        <span class="text-xs font-semibold tabular-nums text-primary">03</span>

        <h2 class="text-base font-semibold text-highlighted">
          {{ t("applications.form.sections.guardian") }}
        </h2>
      </div>

      <div class="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <UFormField
          :label="t('learners.form.firstName')"
          name="guardianFirstName"
          required
          class="min-w-0"
        >
          <UInput
            v-model="state.guardianFirstName"
            :placeholder="t('placeholders.guardianFirstName')"
            :maxlength="80"
            autocomplete="given-name"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('learners.form.lastName')"
          name="guardianLastName"
          required
          class="min-w-0"
        >
          <UInput
            v-model="state.guardianLastName"
            :placeholder="t('placeholders.lastName')"
            :maxlength="80"
            autocomplete="family-name"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.form.relationship')"
          name="relationship"
          required
          class="min-w-0"
        >
          <USelectMenu
            v-model="state.relationship"
            :placeholder="t('placeholders.choose')"
            :items="relationshipItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.form.phone')"
          name="phone"
          required
          class="min-w-0"
        >
          <UInput
            v-model="state.phone"
            :placeholder="t('placeholders.phone')"
            type="tel"
            :maxlength="32"
            autocomplete="tel"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('common.email')"
          :help="t('applications.form.emailHint')"
          name="email"
          class="min-w-0"
        >
          <UInput
            v-model="state.email"
            :placeholder="t('placeholders.email')"
            type="email"
            :maxlength="254"
            autocomplete="email"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.form.occupation')"
          name="occupation"
          class="min-w-0"
        >
          <UInput
            v-model="state.occupation"
            :placeholder="t('placeholders.occupation')"
            :maxlength="80"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.form.address')"
          name="address"
          class="min-w-0 sm:col-span-2"
        >
          <UInput
            v-model="state.address"
            :placeholder="t('placeholders.address')"
            :maxlength="240"
            autocomplete="street-address"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.form.message')"
          name="message"
          class="min-w-0 sm:col-span-2"
        >
          <UTextarea
            v-model="state.message"
            :placeholder="t('placeholders.applicationMessage')"
            :maxlength="2000"
            :rows="3"
            class="w-full"
          />
        </UFormField>
      </div>
    </section>

    <div class="min-w-0 space-y-4 border-t border-default pt-6">
      <slot name="before-submit" />

      <div class="flex justify-end">
        <UButton
          type="submit"
          :label="submitLabel"
          :loading="pending"
          :disabled="!canSubmit"
          trailing-icon="i-lucide-arrow-right"
          size="lg"
          class="w-full justify-center sm:w-auto"
        />
      </div>
    </div>
  </UForm>
</template>
