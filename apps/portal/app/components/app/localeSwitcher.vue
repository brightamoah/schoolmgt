<script lang="ts" setup>
import type { AppLocale } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";

const { tone = "default" } = defineProps<{
  /** Use `ink` on always-dark `.panel-ink` surfaces (such as the footer). */
  tone?: "default" | "ink";
}>();

const FLAGS: Record<AppLocale, string> = {
  en: "i-circle-flags-gb",
  fr: "i-circle-flags-fr",
  es: "i-circle-flags-es",
};

const { locale, locales, setLocale, t } = useI18n();

const items = computed<DropdownMenuItem[]>(() =>
  locales.value.map(item => ({
    label: item.name ?? item.code,
    icon: FLAGS[item.code as AppLocale],
    type: "checkbox" as const,
    checked: item.code === locale.value,
    onSelect: () => {
      void setLocale(item.code as AppLocale);
    },
  })),
);

const currentFlag = computed<string>(
  () => FLAGS[locale.value as AppLocale] ?? FLAGS.en,
);
</script>

<template>
  <UDropdownMenu
    arrow
    :items="items"
    :content="{ align: 'end' }"
  >
    <UButton
      :icon="currentFlag"
      :label="locale.toUpperCase()"
      :aria-label="t('common.language')"
      color="neutral"
      variant="ghost"
      size="sm"
      class="max-md:h-9 cursor-pointer"
      :class="tone === 'ink' ? 'text-ink-muted hover:text-ink-highlighted hover:bg-ink-elevated' : ''"
    />
  </UDropdownMenu>
</template>
