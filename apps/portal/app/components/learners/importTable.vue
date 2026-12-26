<script lang="ts" setup>
import type { SelectMenuItem } from "@nuxt/ui";
import type { DateOrder, SheetColumn, SheetRow } from "~/utils/learnerSheet";
import type { SheetTable } from "~/utils/sheetTable";

/** Learners read from a file: asks what the file does not say, then shows every row for review. */
const { table, fileName } = defineProps<{
  table: SheetTable;
  fileName: string;
}>();

const emit = defineEmits<{
  restart: [];
}>();

const { t } = useI18n();
const terms = useAcademicTerms();
const { current, openYears, yearId, classes, houses, loading, error, refresh } = useLearnerSetup();
const { labels, choiceLabel, countries } = useLearnerSheet();

const IGNORE = "ignore";
const columns = ref<(SheetColumn | null)[]>([]);
const admissionDate = ref<string>(todayIsoDate());
const chosenOrder = ref<DateOrder | null>(null);

watch(() => table, () => {
  columns.value = table.keys
    ? table.keys.map(key => sheetColumns.find(column => column === key) ?? null)
    : matchColumns(table.header, labels.value);
  chosenOrder.value = null;
}, { immediate: true });

const yearItems = computed<SelectMenuItem[]>(() => openYears.value.map(year => ({ label: year.name, value: year.id })));

// Our own template says what each column is; other columns in it are notes people added.
const unmatched = computed(() => table.keys
  ? []
  : table.header.flatMap((heading, index) => heading && !columns.value[index]
      ? [
          { heading, index },
        ]
      : []));
const missing = computed<SheetColumn[]>(() => requiredSheetColumns.filter(column => !columns.value.includes(column)));

const columnItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.import.ignoreColumn"),
    value: IGNORE,
  },
  ...sheetColumns
    .filter(column => !columns.value.includes(column))
    .map(column => ({ label: labels.value[column], value: column })),
]);

function matchColumn(index: number, value: string) {
  columns.value = columns.value.map((column, at) => at !== index
    ? column
    : value === IGNORE
      ? null
      : value as SheetColumn);
}

const dates = computed<string[]>(() => table.lines.flatMap(({ cells }) => columns.value.flatMap((column, index) =>
  column === "date_of_birth" || column === "admission_date"
    ? [cells[index] ?? ""]
    : [])));
const foundOrder = computed<DateOrder | null>(() => dateOrderOf(dates.value));
/** Only asked when the file has dates such as 03/04/2015 and none that settles it. */
const askOrder = computed<boolean>(() => !foundOrder.value && dates.value.some(date => /^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}$/.test(date)));
const dateOrder = computed<DateOrder>({
  get: () => foundOrder.value ?? chosenOrder.value ?? "day",
  set: (value) => {
    chosenOrder.value = value;
  },
});
const orderItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.import.dateOrder.day"),
    value: "day",
  },
  {
    label: t("learners.import.dateOrder.month"),
    value: "month",
  },
]);

const rows = computed<SheetRow[]>(() => {
  if (missing.value.length > 0) return [];
  const context = {
    dateOrder: dateOrder.value,
    admissionDate: admissionDate.value || todayIsoDate(),
    phoneCountry: current.value?.country_code ?? null,
    classes: classes.value,
    houses: houses.value,
    countries: countries(),
    choiceLabel,
  };
  return table.lines.map(({ cells, row }) => readSheetRow(cells, row, columns.value, context));
});
</script>

<template>
  <div class="space-y-6">
    <section class="surface space-y-5 p-5 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2.5">
          <UIcon
            name="i-lucide-file-spreadsheet"
            class="size-5 shrink-0 text-primary"
          />

          <h2 class="type-card-title truncate">
            {{ fileName }}
          </h2>
        </div>

        <UButton
          :label="t('learners.import.another')"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          @click="emit('restart')"
        />
      </div>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <UFormField
          v-if="yearItems.length > 0"
          :label="t('learners.import.year', { classes: terms.classes.toLowerCase() })"
        >
          <USelectMenu
            v-model="yearId"
            :items="yearItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('learners.import.admissionDate')"
          :help="t('learners.import.admissionDateHelp')"
        >
          <FormDatePicker
            v-model="admissionDate"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="askOrder"
          :label="t('learners.import.dateOrder.label')"
        >
          <USelectMenu
            v-model="dateOrder"
            :items="orderItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>
      </div>

      <div
        v-if="unmatched.length > 0"
        class="space-y-3 border-t border-default pt-5"
      >
        <div>
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("learners.import.unmatched.title") }}
          </h3>

          <p class="text-sm text-muted">
            {{ t("learners.import.unmatched.description") }}
          </p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <UFormField
            v-for="item in unmatched"
            :key="item.index"
            :label="item.heading"
          >
            <USelectMenu
              :model-value="IGNORE"
              :items="columnItems"
              value-key="value"
              class="w-full"
              @update:model-value="matchColumn(item.index, String($event))"
            />
          </UFormField>
        </div>
      </div>

      <UAlert
        v-if="missing.length > 0"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="t('learners.import.missing', { columns: missing.map(column => labels[column]).join(', ') })"
      />
    </section>

    <AppLoadError
      v-if="error && !loading"
      :title="t('learners.import.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="loading"
      :rows="4"
    />

    <LearnersImportReview
      v-else-if="current && missing.length === 0"
      :institution-id="current.id"
      :columns="columns"
      :date-order="dateOrder"
      :rows="rows"
      :classes="classes"
      :houses="houses"
      @restart="emit('restart')"
    />
  </div>
</template>
