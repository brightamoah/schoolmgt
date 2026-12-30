<script lang="ts" setup>
import type { CommandPaletteGroup, CommandPaletteItem, NavigationMenuItem } from "@nuxt/ui";

const { t } = useI18n();
const localePath = useLocalePath();
const { sidebarGroups, sidebarFooterLinks } = usePortalNavigation();

const open = ref<boolean>(false);

/** Press G, then the letter. Only pages the person can open get a shortcut. */
const pageKeys: Record<string, string> = {
  "/dashboard": "d",
  "/family": "y",
  "/academics": "a",
  "/people": "p",
  "/organisation": "o",
  "/schedule": "c",
  "/audit": "u",
  "/applications": "i",
  "/learners": "l",
  "/attendance": "t",
  "/assessment": "m",
  "/fees": "f",
  "/settings": "s",
  "/help": "h",
};

const keyByPath = computed<Map<string, string>>(() =>
  new Map(Object.entries(pageKeys).map(([path, key]) => [
    localePath(path),
    key,
  ])));

function toItem(link: NavigationMenuItem, parent?: NavigationMenuItem): CommandPaletteItem {
  const key = keyByPath.value.get(String(link.to));
  return {
    label: link.label,
    suffix: parent?.label,
    icon: link.icon,
    to: link.to,
    disabled: link.disabled,
    kbds: key
      ? [
          "G",
          key.toUpperCase(),
        ]
      : undefined,
  };
}

const groups = computed<CommandPaletteGroup[]>(() => [
  ...sidebarGroups.value.map(group => ({
    id: group.key,
    label: group.label,
    // A section opens on its first tab, so listing the tabs covers the section too.
    items: group.items.flatMap(item =>
      item.children?.length
        ? item.children.map(child => toItem(child, item))
        : [
            toItem(item),
          ]),
  })),
  {
    id: "more",
    label: t("nav.more"),
    items: sidebarFooterLinks.value.map(link => toItem(link)),
  },
]);

const shortcuts = computed(() => ({
  "/": () => {
    open.value = true;
  },
  ...Object.fromEntries(
    groups.value
      .flatMap(group => group.items ?? [])
      .filter(item => item.kbds && !item.disabled)
      .map(item => [
        `g-${keyByPath.value.get(String(item.to))}`,
        () => navigateTo(String(item.to)),
      ]),
  ),
}));
defineShortcuts(shortcuts);
</script>

<template>
  <UDashboardSearch
    v-model:open="open"
    :groups="groups"
    :title="t('nav.searchPages')"
    :placeholder="t('nav.searchPlaceholder')"
    :fuse="{ resultLimit: 30 }"
  />
</template>
