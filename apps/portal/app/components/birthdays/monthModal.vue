<script lang="ts" setup>
import type { Birthday, Institution } from "@athena/contracts";
import type { TabsItem } from "@nuxt/ui";
import { addDays } from "@athena/contracts";

/** Every birthday of a month, one month at a time. */
const { institution, today } = defineProps<{ institution: Institution; today: string }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();

const first = ref<string>(`${today.slice(0, 7)}-01`);
const last = computed<string>(() => addDays(`${addDays(first.value, 31).slice(0, 7)}-01`, -1));
const title = computed<string>(() => new Intl.DateTimeFormat(dateLocale(locale.value), {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(`${first.value}T00:00:00Z`)));
function shift(step: 1 | -1) {
  first.value = `${addDays(first.value, step === 1
    ? 31
    : -1).slice(0, 7)}-01`;
}

const { data, status, error, refresh } = useCachedFetch<{ data: Birthday[] }>("/api/birthdays", {
  key: () => `birthdays-${institution.id}-${first.value}`,
  query: {
    institution_id: computed(() => institution.id),
    from: first,
    to: last,
  },
});

type Group = "all" | Birthday["kind"];
const group = ref<Group>("all");
const groups = computed<TabsItem[]>(() => (["all", "learner", "staff"] as const).map(value => ({
  value,
  label: t(`birthdays.groups.${value}`),
})));
const shown = computed<Birthday[]>(() =>
  (data.value?.data ?? []).filter(item => group.value === "all" || item.kind === group.value));
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('birthdays.title')"
    :ui="{ body: 'space-y-4' }"
  >
    <template #body>
      <div class="flex items-center justify-between gap-3">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="outline"
          :aria-label="t('common.previous')"
          @click="shift(-1)"
        />

        <h3 class="text-base font-semibold text-highlighted first-letter:uppercase">
          {{ title }}
        </h3>

        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="outline"
          :aria-label="t('common.next')"
          @click="shift(1)"
        />
      </div>

      <UTabs
        v-model="group"
        :items="groups"
        :content="false"
        size="sm"
        class="w-full"
      />

      <AppLoadError
        v-if="error && !data"
        :title="t('birthdays.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <SettingsSkeleton
        v-else-if="status === 'pending' && !data"
        :rows="4"
      />

      <AppEmpty
        v-else-if="shown.length === 0"
        icon="i-lucide-cake"
        :title="t('birthdays.none')"
        :description="t('birthdays.noneDescription')"
      />

      <BirthdaysList
        v-else
        :items="shown"
        :today="today"
        class="border-t border-default [&>li]:px-0"
      />
    </template>
  </UModal>
</template>
