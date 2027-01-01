<script lang="ts" setup>
import type { ShareItem } from "~/components/chart/share.vue";

export type AnalyticsCardKind = "trend" | "community" | "byClass" | "levels" | "sex";

const { kind } = defineProps<{
  kind: AnalyticsCardKind;
}>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const { data: dashboard, loading } = useDashboard();

const { uses } = useModules();
const canUseAttendance = computed<boolean>(() =>
  uses("attendance") && (can("attendance.take") || can("attendance.view") || can("attendance.manage")));
const canManageLearners = computed<boolean>(() => can("learners.manage"));
const canManagePeople = computed<boolean>(() => can("people.manage"));

const school = computed(() => dashboard.value?.school ?? null);
const attendance = computed(() => school.value?.attendance ?? null);
const learners = computed(() => school.value?.learners ?? null);
const people = computed(() => dashboard.value?.people ?? null);

const percent = (value: number) => `${Math.round(value * 10) / 10}%`;
const whole = (value: number) => new Intl.NumberFormat(locale.value).format(value);

const trend = computed(() =>
  (attendance.value?.trend ?? [])
    .filter(point => point.rate !== null)
    .map(point => ({
      day: formatDayShort(point.date, locale.value),
      rate: point.rate ?? 0,
    })));

const trendAverage = computed<string>(() => {
  const points = attendance.value?.trend ?? [];
  const counted = points.reduce((sum, point) => sum + point.counted, 0);
  const attended = points.reduce((sum, point) => sum + point.attended, 0);
  return counted > 0
    ? percent((attended / counted) * 100)
    : "—";
});

const byClass = computed(() =>
  (attendance.value?.day.classes ?? [])
    .map((item) => {
      const sum = (key: "attended" | "late" | "absent" | "authorised") =>
        item.registers.reduce((total, register) => total + register[key], 0);
      const late = sum("late");
      return {
        id: item.class_group_id,
        name: item.name,
        onTime: Math.max(0, sum("attended") - late),
        late,
        authorised: sum("authorised"),
        absent: sum("absent"),
      };
    })
    .filter(row => row.onTime + row.late + row.authorised + row.absent > 0));

const byLevel = computed(() =>
  (learners.value?.by_level ?? []).map(row => ({
    level: row.name ?? t("admin.dashboard.analytics.noLevel"),
    learners: row.count,
  })));

const bySex = computed<ShareItem[]>(() => {
  const counts = learners.value?.by_sex;
  if (!counts) return [];
  return [
    {
      key: "female",
      label: t("learners.sex.female"),
      value: counts.female,
    },
    {
      key: "male",
      label: t("learners.sex.male"),
      value: counts.male,
    },
    {
      key: "unknown",
      label: t("admin.dashboard.analytics.notRecorded"),
      value: counts.unknown,
    },
  ].filter(row => row.value > 0);
});

const community = computed<ShareItem[]>(() => {
  const value = people.value;
  if (!value) return [];
  return [
    {
      key: "staff",
      label: t("admin.dashboard.people.staff"),
      value: value.staff,
    },
    {
      key: "guardians",
      label: t("admin.dashboard.people.guardians"),
      value: value.guardians,
    },
    {
      key: "learners",
      label: t("admin.dashboard.analytics.learnerAccounts"),
      value: value.learners,
    },
  ].filter(row => row.value > 0);
});

const communityTotal = computed<number>(() => community.value.reduce((sum, row) => sum + row.value, 0));

function openLevel(bar: { index: number }) {
  const level = learners.value?.by_level[bar.index];
  if (!level) return;
  void navigateTo(localePath({
    path: "/learners",
    query: { level: level.level_id ?? "none", status: "all" },
  }));
}

function openSex(sex: string) {
  void navigateTo(localePath({
    path: "/learners",
    query: { sex, status: "current" },
  }));
}

function openGroup(group: string) {
  void navigateTo(localePath({
    path: "/people",
    query: { group },
  }));
}

function openClass(bar: { index: number }) {
  const id = byClass.value[bar.index]?.id;
  const item = attendance.value?.day.classes.find(row => row.class_group_id === id);
  const register = item?.registers.find(row => row.marked > 0);
  if (!item || !register) return;
  void navigateTo(localePath({
    path: "/attendance/register",
    query: { class: item.class_group_id, date: attendance.value!.day.date, session: register.session },
  }));
}
</script>

<template>
  <!-- Attendance trend -->
  <article
    v-if="kind === 'trend'"
    class="surface flex h-full min-w-0 flex-col gap-4 p-5"
  >
    <header class="flex items-start justify-between gap-3">
      <div class="space-y-1">
        <h3 class="font-semibold text-highlighted">
          {{ t("admin.dashboard.analytics.trendTitle") }}
        </h3>

        <UButton
          v-if="canUseAttendance"
          :label="t('admin.dashboard.analytics.openReports')"
          :to="localePath('/attendance/reports')"
          color="neutral"
          variant="link"
          size="xs"
          trailing-icon="i-lucide-arrow-right"
          class="p-0"
        />
      </div>

      <div class="shrink-0 text-end">
        <USkeleton
          v-if="loading"
          class="h-7 w-16"
        />

        <p
          v-else
          class="text-2xl font-semibold tabular-nums tracking-tight text-highlighted"
        >
          {{ trendAverage }}
        </p>

        <p class="text-xs text-muted">
          {{ t("admin.dashboard.analytics.trendAverage") }}
        </p>
      </div>
    </header>

    <USkeleton
      v-if="loading"
      class="h-60 w-full"
    />

    <ChartFill
      v-else-if="trend.length > 1"
      v-slot="{ height }"
      :min="240"
    >
      <UChart
        type="line"
        points
        :data="trend"
        index="day"
        :categories="[{ key: 'rate', label: t('admin.dashboard.analytics.series.rate'), color: 'primary' }]"
        :format="percent"
        curve="monotone"
        :height="height"
        :legend="false"
        :aria-label="t('admin.dashboard.analytics.trendTitle')"
      />
    </ChartFill>

    <AppEmpty
      v-else
      icon="i-lucide-trending-up"
      size="sm"
      :title="t('admin.dashboard.analytics.trendEmptyTitle')"
      :description="t('admin.dashboard.analytics.trendEmpty')"
      :actions="[{
        label: t('admin.dashboard.actions.takeAttendance'),
        to: localePath('/attendance'),
        icon: 'i-lucide-clipboard-check',
        color: 'neutral',
        variant: 'outline',
      }]"
      class="min-h-60 justify-center py-8"
    />
  </article>

  <!-- Community mix -->
  <article
    v-else-if="kind === 'community'"
    class="surface flex h-full min-w-0 flex-col gap-4 p-5"
  >
    <header>
      <h3 class="font-semibold text-highlighted">
        {{ t("admin.dashboard.analytics.mixCommunityTitle") }}
      </h3>
    </header>

    <USkeleton
      v-if="loading"
      class="mx-auto size-48 rounded-full"
    />

    <ChartShare
      v-else-if="communityTotal > 0"
      :items="community"
      :format="whole"
      :total="whole(communityTotal)"
      :total-label="t('admin.dashboard.analytics.series.people')"
      :label="t('admin.dashboard.analytics.mixCommunityTitle')"
      selectable
      @select="openGroup"
    />

    <AppEmpty
      v-else
      icon="i-lucide-users"
      size="sm"
      :title="t('admin.dashboard.analytics.mixEmptyTitle')"
      :description="t('admin.dashboard.analytics.mixEmpty')"
      :actions="canManagePeople
        ? [{
          label: t('admin.dashboard.actions.invitePeople'),
          to: localePath('/people/invitations'),
          icon: 'i-lucide-send',
          color: 'neutral',
          variant: 'outline',
        }]
        : []"
      class="min-h-56 justify-center py-8"
    />
  </article>

  <!-- Today by class -->
  <article
    v-else-if="kind === 'byClass'"
    class="surface flex h-full min-w-0 flex-col gap-4 p-5"
  >
    <header>
      <h3 class="font-semibold text-highlighted">
        {{ t("admin.dashboard.analytics.attendanceTitle") }}
      </h3>
    </header>

    <USkeleton
      v-if="loading"
      class="h-64 w-full"
    />

    <ChartFill
      v-else-if="byClass.length > 0"
      v-slot="{ height }"
      :min="260"
    >
      <ChartBars
        :data="byClass"
        index="name"
        :categories="[
          { key: 'onTime', label: t('admin.dashboard.analytics.series.onTime'), color: 'success' },
          { key: 'late', label: t('attendance.statuses.late'), color: 'warning' },
          { key: 'authorised', label: t('attendance.reports.authorised'), color: 'info' },
          { key: 'absent', label: t('attendance.statuses.absent'), color: 'error' },
        ]"
        stacked
        :height="height"
        :label="t('admin.dashboard.analytics.attendanceTitle')"
        class="cursor-pointer"
        @select="openClass"
      />
    </ChartFill>

    <AppEmpty
      v-else
      icon="i-lucide-chart-column"
      size="sm"
      :title="t('admin.dashboard.analytics.attendanceEmptyTitle')"
      :description="t('admin.dashboard.analytics.attendanceEmpty')"
      :actions="[{
        label: t('admin.dashboard.actions.takeAttendance'),
        to: localePath('/attendance'),
        icon: 'i-lucide-clipboard-check',
        color: 'neutral',
        variant: 'outline',
      }]"
      class="min-h-48 justify-center py-8"
    />
  </article>

  <!-- Learners by level -->
  <article
    v-else-if="kind === 'levels'"
    class="surface flex h-full min-w-0 flex-col gap-4 p-5"
  >
    <header>
      <h3 class="font-semibold text-highlighted">
        {{ t("admin.dashboard.analytics.levelsTitle") }}
      </h3>
    </header>

    <USkeleton
      v-if="loading"
      class="h-56 w-full"
    />

    <ChartFill
      v-else-if="byLevel.length > 0"
      v-slot="{ height }"
      :min="224"
    >
      <ChartBars
        :data="byLevel"
        index="level"
        :categories="[{ key: 'learners', label: t('admin.dashboard.analytics.series.learners'), color: 'primary' }]"
        :height="height"
        :label="t('admin.dashboard.analytics.levelsTitle')"
        class="cursor-pointer"
        @select="openLevel"
      />
    </ChartFill>

    <AppEmpty
      v-else
      icon="i-lucide-layers"
      size="sm"
      :title="t('admin.dashboard.analytics.levelsEmptyTitle')"
      :description="t('admin.dashboard.analytics.structureEmpty')"
      :actions="canManageLearners
        ? [{
          label: t('nav.learners'),
          to: localePath('/learners'),
          icon: 'i-lucide-backpack',
          color: 'neutral',
          variant: 'outline',
        }]
        : []"
      class="min-h-56 justify-center py-8"
    />
  </article>

  <!-- Learners by sex -->
  <article
    v-else
    class="surface flex h-full min-w-0 flex-col gap-4 p-5"
  >
    <header>
      <h3 class="font-semibold text-highlighted">
        {{ t("admin.dashboard.analytics.sexTitle") }}
      </h3>
    </header>

    <USkeleton
      v-if="loading"
      class="mx-auto size-44 rounded-full"
    />

    <ChartShare
      v-else-if="bySex.length > 0"
      variant="pie"
      :items="bySex"
      :format="whole"
      :height="190"
      :label="t('admin.dashboard.analytics.sexTitle')"
      selectable
      @select="openSex"
    />

    <AppEmpty
      v-else
      icon="i-lucide-pie-chart"
      size="sm"
      :title="t('admin.dashboard.analytics.sexEmptyTitle')"
      :description="t('admin.dashboard.analytics.mixEmpty')"
      :actions="canManageLearners
        ? [{
          label: t('nav.learners'),
          to: localePath('/learners'),
          icon: 'i-lucide-backpack',
          color: 'neutral',
          variant: 'outline',
        }]
        : []"
      class="min-h-56 justify-center py-8"
    />
  </article>
</template>
