<script lang="ts" setup>
import type { AttendanceDay, DayClass } from "@athena/contracts";

const { t } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { can } = usePermissions();

const seesAll = computed<boolean>(() => can("attendance.manage") || can("attendance.view"));

const { data: dashboard, loading } = useDashboard();
const day = computed<AttendanceDay | null>(() => dashboard.value?.school?.attendance?.day ?? null);

const registers = computed(() => day.value?.classes.flatMap(item => item.registers) ?? []);
const submitted = computed<number>(() => registers.value.filter(register => register.status === "submitted").length);
const expected = computed<number>(() => registers.value.reduce((sum, register) => sum + register.expected, 0));
const attended = computed<number>(() => registers.value.reduce((sum, register) => sum + register.attended, 0));
const away = computed<number>(() =>
  registers.value.reduce((sum, register) => sum + register.absent + register.authorised, 0));

const attendanceRate = computed<string>(() => {
  if (expected.value === 0) return "—";
  const pct = (attended.value / expected.value) * 100;
  return `${pct.toFixed(pct % 1 === 0
    ? 0
    : 1)}%`;
});

/** Prioritize the user's own pending classes; admins also see remaining unsubmitted classes. */
const pending = computed<DayClass[]>(() => {
  const unsubmitted = (day.value?.classes ?? [])
    .filter(item => item.registers.some(register => register.status !== "submitted"));

  const mine = unsubmitted.filter(item => item.is_my_class);
  const others = seesAll.value
    ? unsubmitted.filter(item => !item.is_my_class)
    : [];

  return [
    ...mine,
    ...others,
  ].slice(0, 4);
});

function registerLink(item: DayClass) {
  const session = item.registers.find(register => register.status !== "submitted")?.session ?? "daily";
  return localePath({
    path: "/attendance/register",
    query: { class: item.class_group_id, session },
  });
}

const counts = computed(() => [
  {
    key: "registers",
    label: t("attendance.day.registers"),
    value: t("attendance.day.registersValue", { submitted: submitted.value, total: registers.value.length }),
  },
  {
    key: "rate",
    label: t("admin.dashboard.kpis.attendanceRate"),
    value: attendanceRate.value,
  },
  {
    key: "attended",
    label: t("attendance.day.attended"),
    value: String(attended.value),
  },
  {
    key: "away",
    label: t("attendance.day.away"),
    value: String(away.value),
  },
]);
</script>

<template>
  <section
    v-if="loading || (day?.year && day.school_day)"
    class="surface overflow-hidden"
  >
    <NuxtLink
      :to="localePath('/attendance')"
      class="group flex items-start justify-between gap-4 border-b border-default px-5 py-4 transition-colors hover:bg-elevated/60"
    >
      <div class="min-w-0 space-y-1">
        <p class="text-xs font-medium text-muted">
          {{ t("attendance.dashboard.title") }}
        </p>

        <USkeleton
          v-if="loading"
          class="h-6 w-40"
        />

        <p
          v-else
          class="text-lg font-semibold tracking-tight text-highlighted"
        >
          {{ registers.length > 0 && submitted === registers.length
            ? t("attendance.dashboard.allDone")
            : t("attendance.dashboard.outstanding", { count: registers.length - submitted }, registers.length - submitted) }}
        </p>
      </div>

      <UIcon
        name="i-lucide-clipboard-check"
        class="size-5 shrink-0 text-primary"
      />
    </NuxtLink>

    <div
      v-if="seesAll && registers.length > 0"
      class="border-b border-default px-5 py-3"
    >
      <UProgress
        :model-value="submitted"
        :max="registers.length"
        size="sm"
        :color="submitted === registers.length ? 'success' : 'primary'"
      />
    </div>

    <dl
      v-if="seesAll"
      class="grid grid-cols-2 divide-x divide-default sm:grid-cols-4"
    >
      <div
        v-for="item in counts"
        :key="item.key"
        class="space-y-1 px-5 py-4"
      >
        <dt class="truncate text-xs text-muted">
          {{ item.label }}
        </dt>

        <dd class="text-xl font-semibold tabular-nums tracking-tight text-highlighted">
          <USkeleton
            v-if="loading"
            class="h-6 w-10"
          />

          <template v-else>
            {{ item.value }}
          </template>
        </dd>
      </div>
    </dl>

    <ul
      v-if="pending.length > 0"
      v-auto-animate
      class="divide-y divide-default border-t border-default"
    >
      <li
        v-for="item in pending"
        :key="item.class_group_id"
        class="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
      >
        <div class="min-w-0">
          <p class="truncate text-sm font-medium text-highlighted">
            {{ item.name }}
          </p>

          <p
            v-if="item.level_name"
            class="truncate text-[11px] text-dimmed"
          >
            {{ item.level_name }}
          </p>
        </div>

        <UButton
          :label="t('attendance.day.take')"
          :to="registerLink(item)"
          size="sm"
          variant="soft"
          trailing-icon="i-lucide-arrow-right"
        />
      </li>
    </ul>

    <AppEmpty
      v-else-if="!seesAll && !loading"
      size="sm"
      icon="i-lucide-circle-check"
      :title="t('attendance.dashboard.nothingPending', { classes: terms.classes.toLowerCase() })"
      class="px-5 py-8"
    />
  </section>
</template>
