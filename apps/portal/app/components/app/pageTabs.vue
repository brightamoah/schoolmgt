<script lang="ts" setup>
import type { NavigationMenuItem } from "@nuxt/ui";

const { items, label } = defineProps<{
  items: NavigationMenuItem[];
  /** Accessible name of the tab list. */
  label: string;
}>();

/** More tabs than this do not fit on a phone, which shows them as one list instead. */
const MAX_PHONE_TABS = 4;

const route = useRoute();
const { isMobile } = useScreen();

const sections = computed(() => items.map(item => ({
  label: item.label ?? "",
  value: String(item.to ?? ""),
  ...(item.icon
    ? { icon: item.icon }
    : {}),
})));
const asList = computed<boolean>(() => isMobile.value && items.length > MAX_PHONE_TABS);

/** The longest address that the page is at or below. */
const current = computed<string>({
  get: () => sections.value
    .map(item => item.value)
    .filter(path => route.path === path || route.path.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0] ?? "",
  set: (path) => {
    void navigateTo(path);
  },
});
</script>

<template>
  <AppSectionSelect
    v-if="asList"
    v-model="current"
    :items="sections"
    :label="label"
  />

  <UNavigationMenu
    v-else
    :items="items"
    :aria-label="label"
    variant="pill"
    color="primary"
    class="max-w-full overflow-x-auto max-md:[scrollbar-width:none]"
    :ui="{
      root: 'inline-flex w-fit max-w-full',
      list: 'inline-flex items-center gap-1 rounded-lg bg-elevated p-1',
      item: 'shrink-0 py-0',
      link: 'whitespace-nowrap rounded-md px-2.5 py-1.5 max-md:py-2.5 text-xs font-medium gap-1.5 transition-colors before:inset-0 before:rounded-md data-active:text-inverted data-active:before:bg-primary data-active:before:shadow-xs',
      linkLeadingIcon: 'size-4 shrink-0 max-sm:hidden group-data-active:text-inverted',
      linkLabel: 'overflow-visible',
    }"
  />
</template>
