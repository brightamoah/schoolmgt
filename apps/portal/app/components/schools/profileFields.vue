<script lang="ts" setup>
import type { SchoolState } from "~/composables/useSchoolForm";

const state = defineModel<SchoolState>("state", { required: true });

const { t } = useI18n();
const { ownershipItems, genderItems, boardingItems } = useSchoolForm();

const selects = computed(() => [
  {
    name: "ownership",
    label: t("settings.schools.form.ownership"),
    items: ownershipItems.value,
  },
  {
    name: "genderPolicy",
    label: t("settings.schools.form.genderPolicy"),
    items: genderItems.value,
  },
  {
    name: "boarding",
    label: t("settings.schools.form.boarding"),
    items: boardingItems.value,
  },
] as const);
</script>

<template>
  <div class="space-y-4">
    <div class="grid gap-4 sm:grid-cols-3">
      <UFormField
        v-for="field in selects"
        :key="field.name"
        :label="field.label"
        :name="field.name"
      >
        <USelectMenu
          v-model="state[field.name]"
          :items="field.items"
          value-key="value"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      :label="t('settings.schools.form.registration')"
      :description="t('settings.schools.form.registrationHint')"
      name="registrationNumber"
    >
      <UInput
        v-model="state.registrationNumber"
        :placeholder="t('placeholders.registration')"
        :maxlength="60"
        class="w-full sm:w-72"
      />
    </UFormField>
  </div>
</template>
