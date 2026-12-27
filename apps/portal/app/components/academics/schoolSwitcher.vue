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
    class="w-full sm:w-auto"
    :ui="{ root: 'items-center gap-3', label: 'shrink-0 text-muted', container: 'min-w-0 flex-1 sm:flex-initial' }"
  >
    <USelectMenu
      v-model="model"
      :items="items"
      value-key="value"
      icon="i-lucide-school"
      class="w-full sm:w-auto sm:min-w-56"
    />
  </UFormField>
</template>
