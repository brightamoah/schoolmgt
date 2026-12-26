<script lang="ts" setup>
import type { SelectMenuItem } from "@nuxt/ui";

// Shown only when a tenant runs more than one school; one school needs no choice.
const { t } = useI18n();
const { institutions, current, select } = useCurrentInstitution();

const items = computed<SelectMenuItem[]>(() =>
  institutions.value.map(item => ({ label: item.name, value: item.id })),
);

const model = computed<string | undefined>({
  get: () => current.value?.id,
  set: (value) => {
    if (value) select(value);
  },
});
</script>

<template>
  <UFormField
    v-if="institutions.length > 1"
    :label="t('academics.school')"
    orientation="horizontal"
    :ui="{ root: 'items-center gap-3', label: 'text-muted' }"
  >
    <USelectMenu
      v-model="model"
      :items="items"
      value-key="value"
      icon="i-lucide-school"
      class="min-w-56"
    />
  </UFormField>
</template>
