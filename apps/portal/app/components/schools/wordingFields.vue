<script lang="ts" setup>
import type { SchoolState } from "~/composables/useSchoolForm";

const state = defineModel<SchoolState>("state", { required: true });

const { t } = useI18n();
const { levelTermItems, groupTermItems, subjectTermItems, calendarItems } = useSchoolForm();

const example = computed<string>(() => t("settings.schools.form.wordingExample", {
  level: t(`academics.vocab.level.${state.value.levelTerm}.one`),
  group: t(`academics.vocab.group.${state.value.groupTerm}.one`),
  subject: t(`academics.vocab.subject.${state.value.subjectTerm}.one`),
}));

const fields = computed(() => [
  {
    name: "levelTerm",
    label: t("settings.schools.form.levelTerm"),
    items: levelTermItems.value,
  },
  {
    name: "groupTerm",
    label: t("settings.schools.form.groupTerm"),
    items: groupTermItems.value,
  },
  {
    name: "subjectTerm",
    label: t("settings.schools.form.subjectTerm"),
    items: subjectTermItems.value,
  },
] as const);
</script>

<template>
  <div class="space-y-6">
    <div class="space-y-4">
      <p class="text-sm text-muted">
        {{ t("settings.schools.form.wordingHint") }}
      </p>

      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField
          v-for="field in fields"
          :key="field.name"
          :label="field.label"
          :name="field.name"
          required
        >
          <USelectMenu
            v-model="state[field.name]"
            :items="field.items"
            value-key="value"
            class="w-full"
          />
        </UFormField>
      </div>

      <p class="text-sm text-toned">
        {{ example }}
      </p>
    </div>

    <UFormField
      :label="t('settings.schools.form.calendar')"
      :description="t('settings.schools.form.calendarHint')"
      name="calendarStructure"
      required
    >
      <USelectMenu
        v-model="state.calendarStructure"
        :items="calendarItems"
        value-key="value"
        class="w-full sm:w-64"
      />
    </UFormField>
  </div>
</template>
