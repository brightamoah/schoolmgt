<script lang="ts" setup>
import type { SelectMenuItem } from "@nuxt/ui";

// The school people are working on, for every page. Somebody with one school has nothing to choose.
const ALL = "all";
/** Pages about one class or payment of the school, named in the address after the `?`. */
const DETAIL_PAGES = new Set(["attendance-register", "fees-receipt"]);

const { t } = useI18n();
const route = useRoute();
const localePath = useLocalePath();
const confirm = useConfirm();
const unsaved = useHasUnsavedChanges();
const { institutions, current, select, canSeeAll, showsAll, selectAll } = useCurrentInstitution();

const pageName = computed<string>(() => String(route.name ?? "").split("___")[0]!);
const onDashboard = computed<boolean>(() => pageName.value === "dashboard");
const offersAll = computed<boolean>(() => canSeeAll.value && onDashboard.value);

const items = computed<SelectMenuItem[]>(() => [
  ...(offersAll.value
    ? [
        {
          label: t("schoolMenu.all"),
          value: ALL,
          icon: "i-lucide-layout-grid",
        },
      ]
    : []),
  ...institutions.value.map(item => ({ label: item.name, value: item.id, icon: "i-lucide-school" })),
]);

const chosen = computed<string | undefined>(() => offersAll.value && showsAll.value
  ? ALL
  : current.value?.id);
const chosenName = computed<string>(() => chosen.value === ALL
  ? t("schoolMenu.all")
  : current.value?.name ?? "");

async function choose(value: string) {
  if (value === chosen.value) return;
  if (unsaved.value) {
    const confirmed = await confirm({
      type: "warning",
      title: t("schoolMenu.unsaved.title"),
      description: t("schoolMenu.unsaved.description"),
      confirmLabel: t("schoolMenu.unsaved.confirm"),
    });
    if (!confirmed) return;
  }
  if (value === ALL) {
    selectAll();
    return;
  }

  // A learner, class or invoice belongs to the school people leave, so its page goes back to its section first.
  const area = pageName.value.split("-")[0]!;
  if (Object.keys(route.params).length > 0 || DETAIL_PAGES.has(pageName.value)) await navigateTo(localePath(`/${area}`));
  else if (Object.keys(route.query).length > 0) await navigateTo({ path: route.path, query: {} });
  select(value);
}
</script>

<template>
  <USelectMenu
    v-if="institutions.length > 1"
    :model-value="chosen"
    :items="items"
    value-key="value"
    :icon="chosen === ALL ? 'i-lucide-layout-grid' : 'i-lucide-school'"
    size="sm"
    arrow
    color="neutral"
    :aria-label="t('schoolMenu.label', { name: chosenName })"
    :search-input="{ placeholder: t('schoolMenu.search') }"
    class="w-28 sm:w-44 lg:w-56 min-w-0 max-md:min-h-9"
    :ui="{ content: 'w-full' }"
    :content="{ align: 'end' }"
    @update:model-value="choose"
  />
</template>
