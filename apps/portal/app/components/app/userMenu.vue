<script lang="ts" setup>
import type { AppLocale } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";

const { collapsed = false } = defineProps<{
  collapsed?: boolean;
}>();

const LOCALE_FLAGS: Record<AppLocale, string> = {
  en: "i-circle-flags-gb",
  fr: "i-circle-flags-fr",
  es: "i-circle-flags-es",
};

const { t, locale, locales, setLocale } = useI18n();
const colorMode = useColorMode();
const { user, signOut } = usePortalNavigation();

const initials = computed<string>(() =>
  generateInitials(user.value?.name),
);

const roleLabel = computed<string>(() =>
  user.value?.role
    ? t(`roles.${user.value.role}`)
    : "",
);

const items = computed<DropdownMenuItem[][]>(() => [
  [
    {
      type: "label",
      label: user.value?.name ?? "",
      description: user.value?.email ?? "",
      avatar: {
        text: initials.value,
        alt: user.value?.name ?? "",
        size: "sm",
        style: {
          backgroundColor: generateColor(user.value?.id),
        },
        ui: {
          fallback: "text-ink-highlighted",
        },
      },
    },
  ],
  [
    {
      label: t("common.language"),
      icon: "i-lucide-languages",
      children: locales.value.map(item => ({
        label: item.name ?? item.code,
        icon: LOCALE_FLAGS[item.code as AppLocale],
        type: "checkbox" as const,
        checked: item.code === locale.value,
        onSelect: (event: Event) => {
          event.preventDefault();
          void setLocale(item.code as AppLocale);
        },
      })),
    },
    {
      label: t("common.appearance"),
      icon: "i-lucide-sun-moon",
      children: [
        { key: "light", icon: "i-lucide-sun" },
        { key: "dark", icon: "i-lucide-moon" },
        { key: "system", icon: "i-lucide-monitor" },
      ].map(mode => ({
        label: t(`common.colorMode.${mode.key}`),
        icon: mode.icon,
        type: "checkbox" as const,
        checked: colorMode.preference === mode.key,
        onSelect: (event: Event) => {
          event.preventDefault();
          colorMode.preference = mode.key;
        },
      })),
    },
  ],
  [
    {
      label: t("common.signOut"),
      icon: "i-lucide-log-out",
      color: "error" as const,
      onSelect: () => {
        void signOut();
      },
    },
  ],
]);
</script>

<template>
  <UDropdownMenu
    v-if="user"
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{ content: collapsed ? 'w-56' : 'w-(--reka-dropdown-menu-trigger-width)' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      block
      :square="collapsed"
      :aria-label="t('nav.account')"
      class="data-[state=open]:bg-elevated"
      :ui="{ trailingIcon: 'text-dimmed' }"
      :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
    >
      <UAvatar
        size="sm"
        :text="initials"
        :alt="user.name"
        :style="{ backgroundColor: generateColor(user.id) }"
        :ui="{
          fallback: 'text-ink-highlighted',
        }"
      />

      <span
        v-if="!collapsed"
        class="flex-1 min-w-0 overflow-hidden text-left whitespace-nowrap transition-opacity duration-200"
      >
        <span class="block font-medium text-highlighted text-sm truncate">{{ user.name }}</span>

        <span class="block font-normal text-muted text-xs truncate">{{ roleLabel }}</span>
      </span>
    </UButton>
  </UDropdownMenu>
</template>
