<script lang="ts" setup>
import type { AllSchoolsResponse, SchoolFigures } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";
import { UButton } from "#components";

/** Every school of the organisation together, for tenant administrators. Choosing a school opens its own dashboard. */
const { t, locale } = useI18n();
const { select } = useCurrentInstitution();
const { data, status, error, refresh } = useCachedFetch<AllSchoolsResponse>("/api/dashboard/schools", {
  key: "dashboard-schools",
});
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

type Loaded = SchoolFigures & { figures: NonNullable<SchoolFigures["figures"]> };
const schools = computed<SchoolFigures[]>(() => data.value?.data ?? []);
const loaded = computed<Loaded[]>(() => schools.value.filter((school): school is Loaded => school.figures !== null));
const failed = computed<string>(() => schools.value.filter(school => !school.figures).map(school => school.name).join(", "));

const whole = (value: number) => new Intl.NumberFormat(locale.value).format(value);
const percent = (value: number) => `${Math.round(value * 10) / 10}%`;
const sum = (key: keyof Loaded["figures"]) => loaded.value.reduce((total, school) => total + school.figures[key], 0);
function rateOf({ expected, attended }: { expected: number; attended: number }): number | null {
  return expected > 0
    ? (attended / expected) * 100
    : null;
}

/** Money is only added up within one currency. */
const currencies = computed<string[]>(() => [
  ...new Set(loaded.value.map(school => school.currency)),
]);
function moneyTotals(key: "owed_minor" | "collected_minor"): string[] {
  return currencies.value.map((currency) => {
    const total = loaded.value
      .filter(school => school.currency === currency)
      .reduce((amount, school) => amount + school.figures[key], 0);
    return formatMoney(total, currency, locale.value);
  });
}

const stats = computed(() => {
  const rate = rateOf({
    expected: sum("expected"),
    attended: sum("attended"),
  });
  return [
    {
      key: "learners",
      icon: "i-lucide-backpack",
      color: "text-primary",
      values: [
        whole(sum("learners")),
      ],
      meta: t("admin.dashboard.allSchools.learnersMeta", {
        count: whole(sum("enrolled")),
      }),
    },
    {
      key: "classes",
      icon: "i-lucide-users-round",
      color: "text-primary",
      values: [
        whole(sum("classes")),
      ],
      meta: t("admin.dashboard.allSchools.classesMeta", { count: loaded.value.length }, loaded.value.length),
    },
    {
      key: "attendance",
      icon: "i-lucide-clipboard-check",
      color: "text-success",
      values: [
        rate === null
          ? "—"
          : percent(rate),
      ],
      meta: t("admin.dashboard.allSchools.attendanceMeta", {
        submitted: whole(sum("submitted")),
        total: whole(sum("registers")),
      }),
    },
    {
      key: "collected",
      icon: "i-lucide-banknote",
      color: "text-success",
      values: moneyTotals("collected_minor"),
      meta: "",
    },
    {
      key: "owed",
      icon: "i-lucide-hourglass",
      color: "text-warning",
      values: moneyTotals("owed_minor"),
      meta: "",
    },
  ];
});

// Charts name schools by their code: long names under a chart push each other away. The table has both.
const byLearners = computed(() => loaded.value
  .filter(school => school.figures.learners > 0)
  .map(school => ({ school: school.code, learners: school.figures.learners })));
const byAttendance = computed(() => loaded.value.flatMap((school) => {
  const rate = rateOf(school.figures);
  return rate === null
    ? []
    : [
        { school: school.code, rate },
      ];
}));
/** One chart per currency, so no axis mixes two. */
const fees = computed(() => currencies.value.map(currency => ({
  currency,
  rows: loaded.value
    .filter(school => school.currency === currency && (school.figures.collected_minor > 0 || school.figures.owed_minor > 0))
    .map(school => ({
      school: school.code,
      collected: fromMinorUnits(school.figures.collected_minor, currency),
      owed: fromMinorUnits(school.figures.owed_minor, currency),
    })),
  axis: (value: number) => formatMoneyCompact(value, currency, locale.value),
})).filter(chart => chart.rows.length > 0));

const columns = computed<TableColumn<SchoolFigures>[]>(() => {
  const header = (key: string) => createSortableHeader<SchoolFigures>(key, UButton, { size: "sm" });
  const number = (id: string, label: string, value: (school: Loaded) => number, show: (school: Loaded) => string) => ({
    id,
    accessorFn: school => school.figures
      ? value(school as Loaded)
      : -1,
    header: header(label),
    cell: ({ row }) => h("span", { class: "tabular-nums" }, row.original.figures
      ? show(row.original as Loaded)
      : "—"),
  } satisfies TableColumn<SchoolFigures>);
  return [
    {
      accessorKey: "name",
      header: header(t("admin.dashboard.allSchools.school")),
      cell: ({ row }) => h("div", [
        h("p", { class: "font-medium text-highlighted" }, row.original.name),
        h("p", { class: "text-xs text-muted" }, row.original.code),
      ]),
    },
    number("learners", t("admin.dashboard.allSchools.learners"), school => school.figures.learners, school => whole(school.figures.learners)),
    number("classes", t("admin.dashboard.allSchools.classes"), school => school.figures.classes, school => whole(school.figures.classes)),
    number("rate", t("admin.dashboard.allSchools.rate"), school => rateOf(school.figures) ?? -1, (school) => {
      const rate = rateOf(school.figures);
      return rate === null
        ? "—"
        : percent(rate);
    }),
    number("collected", t("admin.dashboard.allSchools.collected"), school => school.figures.collected_minor, school =>
      formatMoney(school.figures.collected_minor, school.currency, locale.value)),
    number("owed", t("admin.dashboard.allSchools.owed"), school => school.figures.owed_minor, school =>
      formatMoney(school.figures.owed_minor, school.currency, locale.value)),
  ];
});

function openByCode(point: { datum: unknown } | null) {
  const code = String((point?.datum as { x?: unknown } | undefined)?.x ?? "");
  const school = schools.value.find(item => item.code === code);
  if (school) select(school.institution_id);
}
</script>

<template>
  <div
    v-auto-animate
    class="space-y-8"
  >
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="6"
    />

    <AppLoadError
      v-else-if="!data"
      key="error"
      :title="t('admin.dashboard.allSchools.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <template v-else>
      <UAlert
        v-if="failed"
        key="failed"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="t('admin.dashboard.allSchools.failed', { names: failed })"
      />

      <dl
        key="stats"
        class="grid grid-cols-2 gap-3 lg:grid-cols-5"
      >
        <div
          v-for="stat in stats"
          :key="stat.key"
          class="surface min-w-0 space-y-1 p-3.5 sm:p-4"
          :class="stat.key === 'owed' ? 'max-lg:col-span-2' : ''"
        >
          <dt class="flex items-center justify-between gap-2 text-xs font-medium text-muted">
            <span>{{ t(`admin.dashboard.allSchools.${stat.key}`) }}</span>

            <UIcon
              :name="stat.icon"
              class="size-4 shrink-0"
              :class="stat.color"
            />
          </dt>

          <dd
            v-for="value in stat.values"
            :key="value"
            class="truncate font-semibold tracking-tight text-highlighted tabular-nums"
            :class="stat.values.length > 1 ? 'text-base' : 'text-xl'"
          >
            {{ value }}
          </dd>

          <dd
            v-if="stat.meta"
            class="text-xs text-pretty text-dimmed"
          >
            {{ stat.meta }}
          </dd>
        </div>
      </dl>

      <div
        key="charts"
        class="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <article class="surface flex min-w-0 flex-col gap-4 p-5">
          <h3 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.allSchools.learnersChart") }}
          </h3>

          <ChartFill
            v-if="byLearners.length > 0"
            v-slot="{ height }"
            :min="240"
          >
            <UChart
              type="bar"
              :data="byLearners"
              index="school"
              :categories="[{ key: 'learners', label: t('admin.dashboard.allSchools.learners'), color: 'primary' }]"
              :format="whole"
              :height="height"
              :legend="false"
              :aria-label="t('admin.dashboard.allSchools.learnersChart')"
              class="cursor-pointer"
              @select="openByCode"
            />
          </ChartFill>

          <AppEmpty
            v-else
            icon="i-lucide-backpack"
            size="sm"
            :title="t('admin.dashboard.allSchools.noLearners')"
            :description="t('admin.dashboard.allSchools.noLearnersHint')"
            class="min-h-56 justify-center py-8"
          />
        </article>

        <article class="surface flex min-w-0 flex-col gap-4 p-5">
          <h3 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.allSchools.attendanceChart") }}
          </h3>

          <ChartFill
            v-if="byAttendance.length > 0"
            v-slot="{ height }"
            :min="240"
          >
            <UChart
              type="bar"
              :data="byAttendance"
              index="school"
              :categories="[{ key: 'rate', label: t('admin.dashboard.allSchools.rate'), color: 'success' }]"
              :format="percent"
              :height="height"
              :legend="false"
              :aria-label="t('admin.dashboard.allSchools.attendanceChart')"
              class="cursor-pointer"
              @select="openByCode"
            />
          </ChartFill>

          <AppEmpty
            v-else
            icon="i-lucide-clipboard-check"
            size="sm"
            :title="t('admin.dashboard.allSchools.noAttendance')"
            :description="t('admin.dashboard.allSchools.noAttendanceHint')"
            class="min-h-56 justify-center py-8"
          />
        </article>

        <article
          v-for="chart in fees"
          :key="chart.currency"
          class="surface flex min-w-0 flex-col gap-4 p-5 lg:col-span-2"
        >
          <h3 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.allSchools.feesChart", { currency: chart.currency }) }}
          </h3>

          <ChartFill
            v-slot="{ height }"
            :min="260"
          >
            <UChart
              type="bar"
              :data="chart.rows"
              index="school"
              :categories="[
                { key: 'collected', label: t('admin.dashboard.allSchools.collected'), color: 'success' },
                { key: 'owed', label: t('admin.dashboard.allSchools.owed'), color: 'warning' },
              ]"
              :format="chart.axis"
              :height="height"
              :aria-label="t('admin.dashboard.allSchools.feesChart', { currency: chart.currency })"
              class="cursor-pointer"
              @select="openByCode"
            />
          </ChartFill>
        </article>
      </div>

      <section
        key="table"
        class="space-y-3"
      >
        <div>
          <h3 class="type-card-title text-highlighted">
            {{ t("admin.dashboard.allSchools.table") }}
          </h3>

          <p class="text-sm text-muted">
            {{ t("admin.dashboard.allSchools.open") }}
          </p>
        </div>

        <AppDataTable
          :data="schools"
          :columns="columns"
          @select="(_event: Event, row: { original: SchoolFigures }) => select(row.original.institution_id)"
        />
      </section>
    </template>
  </div>
</template>
