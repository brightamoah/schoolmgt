<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  ClassGroup,
  ClassReport,
  ClassReportLearner,
  Institution,
} from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import type { ShareItem } from "~/components/chart/share.vue";
import { addDays, localDate } from "@athena/contracts";
import { UButton } from "#components";

const { institution } = defineProps<{
  institution: Institution;
}>();

type RangePreset = "term" | "year" | "last30" | "custom";

const { t, locale } = useI18n();
const terms = useAcademicTerms();
const { can } = usePermissions();
const localePath = useLocalePath();
const openLearner = computed(() => can("learners.view")
  ? (_event: Event, row: { original: { learner_id: string } }) =>
      void navigateTo(localePath({
        path: `/learners/${row.original.learner_id}`,
        query: { tab: "attendance" },
      }))
  : undefined);
const { user } = useUserSession();

const today = localDate(institution.timezone);
const seesAll = computed<boolean>(() => can("attendance.manage") || can("attendance.view"));

const { data: yearData } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
  key: () => `academic-years-${institution.id}`,
  query: { institution_id: institution.id },
});
const {
  data: classData,
  status: classStatus,
  error: classError,
  refresh: refreshClasses,
} = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  key: () => `academic-classes-${institution.id}-all`,
  query: { institution_id: institution.id },
});

const years = computed<AcademicYear[]>(() => yearData.value?.data ?? []);
const currentYear = computed<AcademicYear | undefined>(() =>
  years.value.find(year => year.status === "active") ?? years.value[0]);
const currentTerm = computed(() =>
  currentYear.value?.periods.find(period => period.starts_on <= today && period.ends_on >= today));

/** Teachers report on the classes they teach; leads and pastoral staff on every class. */
const classes = computed<ClassGroup[]>(() =>
  (classData.value?.data ?? []).filter(item =>
    item.academic_year_id === currentYear.value?.id
    && item.status === "active"
    && (seesAll.value || item.teachers.some(teacher => teacher.user_id === user.value?.id))));

const ALL = "all";
const classItems = computed<SelectMenuItem[]>(() => [
  ...(classes.value.length > 1
    ? [
        {
          label: t("assessment.list.allClasses", {
            classes: terms.value.classes.toLowerCase(),
          }),
          value: ALL,
        },
      ]
    : []),
  ...classes.value.map(item => ({ label: item.name, value: item.id })),
]);

const classId = ref<string | undefined>(undefined);
watch(classes, (list) => {
  if (list.some(item => item.id === classId.value) || (classId.value === ALL && list.length > 1)) return;
  classId.value = list.length > 1
    ? ALL
    : list[0]?.id;
}, { immediate: true });
const showsAll = computed<boolean>(() => classId.value === ALL);

const preset = ref<RangePreset>("term");
const customFrom = ref<string>(addDays(today, -30));
const customTo = ref<string>(today);

const presetItems = computed<SelectMenuItem[]>(() => [
  ...(currentTerm.value
    ? [
        { label: currentTerm.value.name, value: "term" },
      ]
    : []),
  ...(currentYear.value
    ? [
        { label: currentYear.value.name, value: "year" },
      ]
    : []),
  {
    label: t("attendance.reports.last30"),
    value: "last30",
  },
  {
    label: t("attendance.reports.custom"),
    value: "custom",
  },
]);

watch(presetItems, (items) => {
  if (!items.some(item => (item as { value: string }).value === preset.value)) {
    preset.value = (items[0] as { value: RangePreset } | undefined)?.value ?? "last30";
  }
}, { immediate: true });

function clamp(value: string): string {
  return value > today
    ? today
    : value;
}

const range = computed<{ from: string; to: string }>(() => {
  if (preset.value === "term" && currentTerm.value) {
    return {
      from: currentTerm.value.starts_on,
      to: clamp(currentTerm.value.ends_on),
    };
  }
  if (preset.value === "year" && currentYear.value) {
    return {
      from: currentYear.value.starts_on,
      to: clamp(currentYear.value.ends_on),
    };
  }
  if (preset.value === "custom") {
    return customFrom.value <= customTo.value
      ? { from: customFrom.value, to: customTo.value }
      : { from: customTo.value, to: customFrom.value };
  }
  return {
    from: addDays(today, -30),
    to: today,
  };
});

const { data, error, refresh } = useCachedFetch<{ data: ClassReport }>("/api/attendance/reports/class", {
  key: () => `attendance-report-${showsAll.value ? currentYear.value?.id : classId.value}-${range.value.from}-${range.value.to}`,
  query: {
    institution_id: institution.id,
    class_group_id: computed(() => showsAll.value
      ? undefined
      : classId.value),
    academic_year_id: computed(() => showsAll.value
      ? currentYear.value?.id
      : undefined),
    from: computed(() => range.value.from),
    to: computed(() => range.value.to),
  },
  immediate: false,
  watch: false,
});

watch([classId, range], () => {
  if (classId.value) void refresh();
}, { immediate: true });

const report = computed<ClassReport | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() =>
  (classStatus.value === "pending" && !classData.value) || (Boolean(classId.value) && !report.value && !error.value));
const lowCount = computed<number>(() => report.value?.learners.filter(learner => learner.low).length ?? 0);

type MarkKind = "present" | "late" | "authorised" | "unauthorised";
const markLabels = computed<Record<MarkKind, string>>(() => ({
  present: t("attendance.statuses.present"),
  late: t("attendance.statuses.late"),
  authorised: t("attendance.reports.authorised"),
  unauthorised: t("attendance.reports.unauthorised"),
}));
const markColors = {
  present: "success",
  late: "warning",
  authorised: "info",
  unauthorised: "error",
} as const;
function countMarks(totals: ClassReport["totals"], kind: MarkKind): number {
  if (kind === "present") return totals.counts.present + totals.counts.remote;
  return kind === "late"
    ? totals.counts.late
    : totals[kind];
}

const mixChartData = computed<ShareItem[]>(() => {
  const totals = report.value?.totals;
  if (!totals) return [];
  return (Object.keys(markColors) as MarkKind[])
    .map(kind => ({
      key: kind,
      label: markLabels.value[kind],
      value: countMarks(totals, kind),
      color: markColors[kind],
    }))
    .filter(item => item.value > 0);
});
const whole = (value: number) => new Intl.NumberFormat(locale.value).format(value);

/** Whose marks make up a part of the chart, the most first. */
const openMark = ref<MarkKind | null>(null);
const markOpen = ref<boolean>(false);
const markLearners = computed(() => {
  const kind = openMark.value;
  if (!kind) return [];
  return (report.value?.learners ?? [])
    .map(learner => ({
      learner,
      count: countMarks(learner.totals, kind),
    }))
    .filter(row => row.count > 0)
    .sort((a, b) => b.count - a.count);
});
function showMark(kind: string) {
  openMark.value = kind as MarkKind;
  markOpen.value = true;
}

const learnerRateData = computed(() => {
  const current = report.value;
  if (!current) return [];
  return [...current.learners]
    .filter(learner => learner.totals.rate !== null)
    .sort((a, b) => (a.totals.rate ?? 0) - (b.totals.rate ?? 0))
    .slice(0, 12)
    .map(learner => ({
      id: learner.learner_id,
      learner: learnerDisplayName(learner).split(/\s+/)[0] || learner.admission_number,
      rate: Math.round((learner.totals.rate ?? 0) * 10) / 10,
    }));
});

/** Every class with its rate, the lowest first. Choosing one opens its own report. */
const classRateData = computed(() => (report.value?.classes ?? [])
  .filter(item => item.totals.rate !== null)
  .sort((a, b) => a.totals.rate! - b.totals.rate!)
  .map(item => ({ id: item.id, class: item.name, rate: item.totals.rate! })));

function openClass(point: { datum: unknown } | null) {
  const name = (point?.datum as { x?: unknown } | undefined)?.x;
  const row = classRateData.value.find(item => item.class === name);
  if (row) classId.value = row.id;
}

function openRate(point: { datum: unknown } | null) {
  const name = (point?.datum as { x?: unknown } | undefined)?.x;
  const row = learnerRateData.value.find(item => item.learner === name);
  if (row) {
    openLearner.value?.(new Event("select"), {
      original: { learner_id: row.id },
    });
  }
}

function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

const columns = computed<TableColumn<ClassReportLearner>[]>(() => [
  {
    id: "learner",
    accessorFn: learnerDisplayName,
    header: createSortableHeader(t("attendance.reports.learner"), UButton, { size: "sm" }),
  },
  ...(showsAll.value
    ? [
        {
          accessorKey: "class_name",
          header: createSortableHeader<ClassReportLearner>(terms.value.class, UButton, { size: "sm" }),
        },
      ]
    : []),
  {
    id: "present",
    accessorFn: row => row.totals.counts.present + row.totals.counts.remote,
    header: createSortableHeader(t("attendance.statuses.present"), UButton, { size: "sm" }),
  },
  {
    id: "late",
    accessorFn: row => row.totals.counts.late,
    header: createSortableHeader(t("attendance.statuses.late"), UButton, { size: "sm" }),
  },
  {
    id: "absent",
    accessorFn: row => row.totals.unauthorised,
    header: createSortableHeader(t("attendance.reports.unauthorised"), UButton, { size: "sm" }),
  },
  {
    id: "authorised",
    accessorFn: row => row.totals.authorised,
    header: createSortableHeader(t("attendance.reports.authorised"), UButton, { size: "sm" }),
  },
  {
    id: "rate",
    accessorFn: row => row.totals.rate ?? -1,
    header: createSortableHeader(t("attendance.reports.rate"), UButton, { size: "sm" }),
  },
]);

function formatRate(rate: number | null): string {
  return rate === null
    ? "—"
    : `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(rate)}%`;
}

/** Spreadsheet-safe CSV: quotes every cell and neutralises formula prefixes. */
function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text)
    ? `'${text}`
    : text;
  return `"${safe.replaceAll("\"", "\"\"")}"`;
}

function exportCsv() {
  if (!report.value) return;
  const header = [
    t("learners.columns.admissionNumber"),
    t("attendance.reports.learner"),
    terms.value.class,
    t("attendance.statuses.present"),
    t("attendance.statuses.late"),
    t("attendance.statuses.remote"),
    t("attendance.reports.unauthorised"),
    t("attendance.reports.authorised"),
    t("attendance.reports.counted"),
    t("attendance.reports.rate"),
  ];
  const rows = report.value.learners.map(learner => [
    learner.admission_number,
    learnerDisplayName(learner),
    learner.class_name,
    learner.totals.counts.present,
    learner.totals.counts.late,
    learner.totals.counts.remote,
    learner.totals.unauthorised,
    learner.totals.authorised,
    learner.totals.counted,
    learner.totals.rate ?? "",
  ]);
  const csv = [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const scope = showsAll.value
    ? t("assessment.list.allClasses", {
        classes: terms.value.classes.toLowerCase(),
      })
    : report.value.classes[0]?.name ?? "";
  link.download = `${scope}-${report.value.from}-${report.value.to}.csv`.replaceAll(/[^\w.-]+/g, "-");
  link.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="flex w-full flex-wrap items-end gap-3 sm:w-auto">
        <UFormField
          :label="terms.class"
          class="w-full sm:w-auto"
        >
          <USelectMenu
            v-model="classId"
            :items="classItems"
            value-key="value"
            :placeholder="t('attendance.reports.chooseClass', { class: terms.class.toLowerCase() })"
            class="w-full sm:w-56"
          />
        </UFormField>

        <UFormField
          :label="t('attendance.reports.period')"
          class="w-full sm:w-auto"
        >
          <USelectMenu
            v-model="preset"
            :items="presetItems"
            value-key="value"
            class="w-full sm:w-48"
          />
        </UFormField>

        <template v-if="preset === 'custom'">
          <UFormField
            :label="t('attendance.reports.from')"
            class="min-w-36 flex-1 sm:w-auto sm:flex-none"
          >
            <div class="w-full sm:w-44">
              <FormDatePicker
                v-model="customFrom"
                :max="today"
              />
            </div>
          </UFormField>

          <UFormField
            :label="t('attendance.reports.to')"
            class="min-w-36 flex-1 sm:w-auto sm:flex-none"
          >
            <div class="w-full sm:w-44">
              <FormDatePicker
                v-model="customTo"
                :max="today"
              />
            </div>
          </UFormField>
        </template>
      </div>

      <UButton
        v-if="report && report.learners.length > 0"
        :label="t('attendance.reports.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        @click="exportCsv"
      />
    </div>

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="5"
      />

      <AppLoadError
        v-else-if="classError"
        key="class-error"
        :title="t('attendance.loadError')"
        :error="classError"
        @retry="refreshClasses()"
      />

      <AppEmpty
        v-else-if="classes.length === 0"
        key="no-classes"
        icon="i-lucide-clipboard-check"
        :title="seesAll
          ? t('attendance.day.noClasses.title', { classes: terms.classes.toLowerCase() })
          : t('attendance.day.notAssigned.title', { classes: terms.classes.toLowerCase() })"
        class="surface py-16"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('attendance.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="report"
        key="report"
        class="space-y-6"
      >
        <dl class="surface grid grid-cols-2 overflow-hidden rounded-xl lg:grid-cols-4 lg:divide-x lg:divide-default">
          <div class="space-y-1 p-5">
            <dt class="text-sm text-muted">
              {{ t("attendance.reports.rate") }}
            </dt>

            <dd class="text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
              {{ formatRate(report.totals.rate) }}
            </dd>
          </div>

          <div class="space-y-1 p-5">
            <dt class="text-sm text-muted">
              {{ t("attendance.reports.registers") }}
            </dt>

            <dd class="text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
              {{ report.registers }}
            </dd>
          </div>

          <div class="space-y-1 p-5">
            <dt class="text-sm text-muted">
              {{ t("attendance.reports.absences") }}
            </dt>

            <dd class="text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
              {{ report.totals.unauthorised + report.totals.authorised }}
            </dd>
          </div>

          <div class="space-y-1 p-5">
            <dt class="flex items-center gap-2 text-sm text-muted">
              <UIcon
                name="i-lucide-triangle-alert"
                class="size-4"
                :class="[lowCount > 0 ? 'text-warning' : 'text-dimmed']"
              />
              {{ t("attendance.reports.low", { percent: report.low_attendance_percent }) }}
            </dt>

            <dd class="text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
              {{ lowCount }}
            </dd>
          </div>
        </dl>

        <UAlert
          v-if="report.registers === 0"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('attendance.reports.noRegisters')"
        />

        <div
          v-else
          class="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <section class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-5">
            <header>
              <h3 class="font-semibold tracking-tight text-highlighted">
                {{ t("attendance.reports.charts.mixTitle") }}
              </h3>
            </header>

            <ChartShare
              v-if="mixChartData.length > 0"
              :items="mixChartData"
              :format="whole"
              :total="formatRate(report.totals.rate)"
              :total-label="t('attendance.reports.rate')"
              :label="t('attendance.reports.charts.mixTitle')"
              selectable
              @select="showMark"
            />
          </section>

          <section class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-7">
            <header class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="font-semibold tracking-tight text-highlighted">
                {{ showsAll
                  ? t("attendance.reports.charts.classesTitle", { class: terms.class.toLowerCase() })
                  : t("attendance.reports.charts.learnersTitle") }}
              </h3>

              <span class="text-xs text-dimmed">
                {{ showsAll ? t("attendance.reports.charts.classesLowestFirst") : t("attendance.reports.charts.lowestFirst") }}
              </span>
            </header>

            <ChartFill
              v-if="showsAll"
              v-slot="{ height }"
              :min="220"
            >
              <UChart
                type="bar"
                :data="classRateData"
                index="class"
                :categories="[{ key: 'rate', label: t('attendance.reports.rate'), color: 'primary' }]"
                :format="formatPercent"
                :height="height"
                :legend="false"
                :aria-label="t('attendance.reports.charts.classesTitle', { class: terms.class.toLowerCase() })"
                class="cursor-pointer"
                @select="openClass"
              />
            </ChartFill>

            <ChartFill
              v-else-if="learnerRateData.length > 0"
              v-slot="{ height }"
              :min="220"
            >
              <UChart
                type="bar"
                :data="learnerRateData"
                index="learner"
                :categories="[{ key: 'rate', label: t('attendance.reports.rate'), color: 'primary' }]"
                :format="formatPercent"
                :height="height"
                :legend="false"
                :aria-label="t('attendance.reports.charts.learnersTitle')"
                :class="openLearner ? 'cursor-pointer' : ''"
                @select="openRate"
              />
            </ChartFill>
          </section>
        </div>

        <AppDataTable
          :data="report.learners"
          :columns="columns"
          :on-select="openLearner"
        >
          <template #learner-cell="{ row }">
            <div>
              <p class="font-medium text-highlighted">
                {{ learnerDisplayName(row.original) }}
              </p>

              <p class="text-sm text-muted">
                {{ row.original.admission_number }}
              </p>
            </div>
          </template>

          <template #present-cell="{ row }">
            <span class="tabular-nums">{{ row.original.totals.counts.present + row.original.totals.counts.remote }}</span>
          </template>

          <template #late-cell="{ row }">
            <span class="tabular-nums">{{ row.original.totals.counts.late }}</span>
          </template>

          <template #absent-cell="{ row }">
            <span
              class="tabular-nums"
              :class="[row.original.totals.unauthorised > 0 ? 'font-medium text-error' : '']"
            >
              {{ row.original.totals.unauthorised }}
            </span>
          </template>

          <template #authorised-cell="{ row }">
            <span class="tabular-nums">{{ row.original.totals.authorised }}</span>
          </template>

          <template #rate-cell="{ row }">
            <div class="flex min-w-36 items-center gap-3">
              <UProgress
                :model-value="row.original.totals.rate ?? 0"
                :color="row.original.low ? 'warning' : 'success'"
                size="sm"
                class="w-20"
              />

              <span class="tabular-nums">{{ formatRate(row.original.totals.rate) }}</span>

              <UBadge
                v-if="row.original.low"
                :label="t('attendance.reports.lowBadge')"
                color="warning"
                variant="subtle"
                size="sm"
              />
            </div>
          </template>
        </AppDataTable>

        <p class="text-sm text-muted">
          {{ t("attendance.reports.footnote", { from: formatDay(report.from, locale), to: formatDay(report.to, locale) }) }}
        </p>
      </div>
    </div>

    <USlideover
      v-if="openMark"
      v-model:open="markOpen"
      :title="markLabels[openMark]"
      :description="t('attendance.reports.charts.behind')"
    >
      <template #body>
        <ul class="divide-y divide-default">
          <li
            v-for="row in markLearners"
            :key="row.learner.learner_id"
          >
            <component
              :is="openLearner ? 'button' : 'div'"
              :type="openLearner ? 'button' : undefined"
              class="flex w-full items-center gap-3 px-2 py-3 text-start text-sm"
              :class="openLearner ? 'cursor-pointer hover:bg-elevated/50' : ''"
              @click="openLearner?.($event, { original: row.learner })"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-highlighted">{{ learnerDisplayName(row.learner) }}</span>

                <span class="block truncate text-xs text-muted">{{ row.learner.admission_number }}</span>
              </span>

              <span class="font-medium tabular-nums text-highlighted">{{ whole(row.count) }}</span>
            </component>
          </li>
        </ul>
      </template>
    </USlideover>
  </div>
</template>
