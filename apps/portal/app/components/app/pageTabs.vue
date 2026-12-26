<script lang="ts" setup>
import type { NavigationMenuItem } from "@nuxt/ui";

const { items, label } = defineProps<{
  items: NavigationMenuItem[];
  /** Accessible name of the tab list. */
  label: string;
}>();
</script>

<template>
  <UNavigationMenu
    :items="items"
    :aria-label="label"
    variant="pill"
    color="primary"
    class="max-w-full overflow-x-auto"
    :ui="{
      root: 'inline-flex w-fit max-w-full',
      list: 'inline-flex items-center gap-1 rounded-lg bg-elevated p-1',
      item: 'shrink-0 py-0',
      link: 'whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium gap-1.5 transition-colors before:inset-0 before:rounded-md data-active:text-inverted data-active:before:bg-primary data-active:before:shadow-xs',
      linkLeadingIcon: 'size-4 shrink-0 group-data-active:text-inverted',
      linkLabel: 'overflow-visible',
    }"
  />
</template>
