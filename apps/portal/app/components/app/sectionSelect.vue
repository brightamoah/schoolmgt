<script lang="ts" setup>
import type { SelectMenuItem } from "@nuxt/ui";

// Sections of a page on a phone, where a row of tabs would run off the screen.
export interface SectionItem { label: string; value: string; icon?: string }

const { items, label } = defineProps<{
  items: SectionItem[];
  /** Accessible name of the list. */
  label: string;
}>();
const value = defineModel<string>({ required: true });

const options = computed<SelectMenuItem[]>(() => items.map(item => ({ ...item })));
const icon = computed<string | undefined>(() => items.find(item => item.value === value.value)?.icon);
</script>

<template>
  <USelectMenu
    v-model="value"
    :items="options"
    value-key="value"
    :icon="icon"
    :aria-label="label"
    :search-input="items.length > 6"
    size="lg"
    class="w-full"
    :ui="{ base: 'font-medium', leadingIcon: 'text-primary' }"
  />
</template>
