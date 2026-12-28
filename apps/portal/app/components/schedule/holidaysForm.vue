<script lang="ts" setup>
import type { AcademicYearListResponse, Institution } from "@athena/contracts";
import { suggestHolidays } from "@athena/contracts";

/** Suggests the year's public holidays; a person corrects the dates before they are added. */
const { institution } = defineProps<{ institution: Institution }>();
const emit = defineEmits<{ added: [] }>();
const open = defineModel<boolean>("open", { default: false });

interface HolidayRow {
  key: string;
  title: string;
  date: string;
  included: boolean;
  announced: boolean;
}

const { t } = useI18n();
const { run, pending } = useApiAction();

const { data, status, error, refresh } = useFetch<AcademicYearListResponse>("/api/academics/years", {
  method: "GET",
  key: () => `academic-years-${institution.id}`,
  query: {
    institution_id: computed(() => institution.id),
  },
  lazy: true,
  immediate: false,
  watch: false,
});

const year = computed(() => data.value?.data.find(item => item.status === "active") ?? null);
const rows = ref<HolidayRow[]>([]);
const chosen = computed<HolidayRow[]>(() => rows.value.filter(row => row.included && row.date));

function suggest() {
  rows.value = year.value
    ? suggestHolidays(scheduleCountry(institution), year.value.starts_on, year.value.ends_on).map(item => ({
        key: `${item.key}-${item.date}`,
        title: t(`schedule.holidays.names.${item.key}`),
        date: item.date ?? "",
        included: item.date !== null,
        announced: item.date === null,
      }))
    : [];
}
watch(open, async (value) => {
  if (!value) return;
  await refresh();
  suggest();
}, { immediate: true });

async function submit() {
  const result = await run(() => $fetch("/api/schedule/holidays", {
    method: "POST",
    body: {
      institution_id: institution.id,
      holidays: chosen.value.map(({ title, date }) => ({ title, date })),
    },
  }));
  if (result) {
    emit("added");
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('schedule.holidays.title')"
    :description="t('schedule.holidays.description')"
    :ui="{ content: 'sm:max-w-xl', footer: 'justify-end' }"
  >
    <template #body>
      <AppLoadError
        v-if="error"
        :title="t('academics.loadError')"
        :error="error"
        @retry="refresh().then(suggest)"
      />

      <SettingsSkeleton
        v-else-if="status !== 'success'"
        :rows="6"
      />

      <AppEmpty
        v-else-if="!year"
        icon="i-lucide-calendar-range"
        :title="t('schedule.holidays.noYear.title')"
        :description="t('schedule.holidays.noYear.description')"
      />

      <ul
        v-else
        class="divide-y divide-default"
      >
        <li
          v-for="row in rows"
          :key="row.key"
          class="grid items-center gap-x-4 gap-y-2 py-2.5 sm:grid-cols-[1fr_13rem]"
        >
          <UCheckbox
            v-model="row.included"
            :label="row.title"
            :description="row.announced ? t('schedule.holidays.announced') : undefined"
          />

          <FormDatePicker
            v-model="row.date"
            :min="year.starts_on"
            :max="year.ends_on"
            :aria-label="row.title"
            @update:model-value="row.included = Boolean($event)"
          />
        </li>
      </ul>
    </template>

    <template #footer>
      <UButton
        :label="t('common.cancel')"
        color="neutral"
        variant="ghost"
        @click="open = false"
      />

      <UButton
        :label="t('schedule.holidays.action', { count: chosen.length }, chosen.length)"
        icon="i-lucide-palmtree"
        :disabled="chosen.length === 0"
        :loading="pending"
        @click="submit"
      />
    </template>
  </UModal>
</template>
