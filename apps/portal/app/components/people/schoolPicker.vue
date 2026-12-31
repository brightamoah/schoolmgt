<script lang="ts" setup>
import type { SelectMenuItem } from "@nuxt/ui";

/** The schools somebody belongs to. Hidden where there is only one, which the server fills in. */
const { error } = defineProps<{ error?: string }>();
const model = defineModel<string[]>({ required: true });

const { t } = useI18n();
const { institutions } = useCurrentInstitution();
const items = computed<SelectMenuItem[]>(() => institutions.value.map(item => ({ label: item.name, value: item.id })));
</script>

<template>
  <UFormField
    v-if="institutions.length > 1"
    :label="t('people.schools.label')"
    :description="t('people.schools.description')"
    :error="error"
    name="institution_ids"
    required
  >
    <USelectMenu
      v-model="model"
      :items="items"
      value-key="value"
      multiple
      icon="i-lucide-school"
      :placeholder="t('placeholders.choose')"
      class="w-full"
    />
  </UFormField>
</template>
