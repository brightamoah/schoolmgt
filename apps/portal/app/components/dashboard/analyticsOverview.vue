<script lang="ts" setup>
const { t, locale } = useI18n();
const localePath = useLocalePath();
const { can } = usePermissions();
const { data: dashboard, loading } = useDashboard();

const canUseAttendance = computed<boolean>(() =>
  can("attendance.take") || can("attendance.view") || can("attendance.manage"));
const canViewLearners = computed<boolean>(() => can("learners.view"));
const canManageLearners = computed<boolean>(() => can("learners.manage"));
const canViewPeople = computed<boolean>(() => can("people.view"));
const canManagePeople = computed<boolean>(() => can("people.manage"));

const school = computed(() => dashboard.value?.school ?? null);
const attendance = computed(() => school.value?.attendance ?? null);
const learners = computed(() => school.value?.learners ?? null);
const people = computed(() => dashboard.value?.people ?? null);

const shortDate = computed(() => new Intl.DateTimeFormat(locale.value, { day: "numeric", month: "short", timeZone: "UTC" }));
const percent = (value: number) => `${Math.round(value * 10) / 10}%`;

/** Attendance rate per school day, oldest first. */
const trend = computed(() =>
  (attendance.value?.trend ?? [])
    .filter(point => point.rate !== null)
    .map(point => ({
      day: shortDate.value.format(new Date(`${point.date}T00:00:00Z`)),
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

/** Today's marks per class, stacked by kind. */
const byClass = computed(() =>
  (attendance.value?.day.classes ?? [])
    .map((item) => {
      const sum = (key: "attended" | "late" | "absent" | "authorised") =>
        item.registers.reduce((total, register) => total + register[key], 0);
      const late = sum("late");
      return {
        name: item.name,
        onTime: Math.max(0, sum("attended") - late),
        late,
        authorised: sum("authorised"),
        absent: sum("absent"),
      };
    })
    .filter(row => row.onTime + row.late + row.authorised + row.absent > 0)
    .slice(0, 12));

const byLevel = computed(() =>
  (learners.value?.by_level ?? []).map(row => ({
    level: row.name ?? t("admin.dashboard.analytics.noLevel"),
    learners: row.count,
  })));

const bySex = computed(() => {
  const counts = learners.value?.by_sex;
  if (!counts) return [];
  return [
    {
      label: t("learners.sex.female"),
      count: counts.female,
    },
    {
      label: t("learners.sex.male"),
      count: counts.male,
    },
    {
      label: t("admin.dashboard.analytics.notRecorded"),
      count: counts.unknown,
    },
  ].filter(row => row.count > 0);
});

const community = computed(() => {
  const value = people.value;
  if (!value) return [];
  return [
    {
      label: t("admin.dashboard.people.staff"),
      count: value.staff,
    },
    {
      label: t("admin.dashboard.people.guardians"),
      count: value.guardians,
    },
    {
      label: t("admin.dashboard.analytics.learnerAccounts"),
      count: value.learners,
    },
  ].filter(row => row.count > 0);
});

const communityTotal = computed<number>(() => community.value.reduce((sum, row) => sum + row.count, 0));

const showAttendance = computed<boolean>(() => canUseAttendance.value && Boolean(attendance.value?.day.year));
const showLearners = computed<boolean>(() => canViewLearners.value && Boolean(learners.value));
const visible = computed<boolean>(() =>
  loading.value || showAttendance.value || showLearners.value || (canViewPeople.value && Boolean(people.value)));
</script>

<template>
  <section
    v-if="visible"
    class="space-y-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="type-card-title text-highlighted">
        {{ t("admin.dashboard.analytics.title") }}
      </h3>

      <UButton
        v-if="canUseAttendance"
        :label="t('admin.dashboard.analytics.openReports')"
        :to="localePath('/attendance/reports')"
        color="neutral"
        variant="link"
        size="sm"
        trailing-icon="i-lucide-arrow-right"
      />
    </div>

    <div class="grid gap-4 lg:grid-cols-12">
      <!-- Attendance trend: the headline chart -->
      <article
        v-if="loading || showAttendance"
        class="surface space-y-4 p-5 lg:col-span-8"
      >
        <header class="flex items-start justify-between gap-3">
          <h4 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.analytics.trendTitle") }}
          </h4>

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

        <UChart
          v-else-if="trend.length > 1"
          type="line"
          points
          :data="trend"
          index="day"
          :categories="[{ key: 'rate', label: t('admin.dashboard.analytics.series.rate'), color: 'primary' }]"
          :format="percent"
          curve="monotone"
          :height="240"
          :legend="false"
          :aria-label="t('admin.dashboard.analytics.trendTitle')"
        />

        <UEmpty
          v-else
          variant="naked"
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
        >
          <template #leading>
            <UIcon
              name="i-lucide-trending-up"
              class="size-7 text-dimmed"
            />
          </template>
        </UEmpty>
      </article>

      <!-- Community mix -->
      <article
        v-if="canViewPeople && (loading || people)"
        class="surface space-y-4 p-5"
        :class="loading || showAttendance ? 'lg:col-span-4' : 'lg:col-span-6'"
      >
        <header>
          <h4 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.analytics.mixCommunityTitle") }}
          </h4>
        </header>

        <USkeleton
          v-if="loading"
          class="mx-auto size-48 rounded-full"
        />

        <UChart
          v-else-if="communityTotal > 0"
          type="donut"
          :data="community"
          index="label"
          :categories="[{ key: 'count', label: t('admin.dashboard.analytics.series.people') }]"
          :height="220"
          :thickness="20"
          :aria-label="t('admin.dashboard.analytics.mixCommunityTitle')"
        >
          <template #center>
            <span class="text-2xl font-semibold tabular-nums text-highlighted">{{ communityTotal }}</span>

            <span class="text-xs text-muted">{{ t("admin.dashboard.analytics.series.people") }}</span>
          </template>
        </UChart>

        <UEmpty
          v-else
          variant="naked"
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
        >
          <template #leading>
            <UIcon
              name="i-lucide-users"
              class="size-7 text-dimmed"
            />
          </template>
        </UEmpty>
      </article>

      <!-- Today by class -->
      <article
        v-if="!loading && showAttendance"
        class="surface space-y-4 p-5 lg:col-span-12"
      >
        <header>
          <h4 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.analytics.attendanceTitle") }}
          </h4>
        </header>

        <UChart
          v-if="byClass.length > 0"
          type="bar"
          :data="byClass"
          index="name"
          :categories="[
            { key: 'onTime', label: t('admin.dashboard.analytics.series.onTime'), color: 'success' },
            { key: 'late', label: t('attendance.statuses.late'), color: 'warning' },
            { key: 'authorised', label: t('attendance.reports.authorised'), color: 'info' },
            { key: 'absent', label: t('attendance.statuses.absent'), color: 'error' },
          ]"
          stacked
          :height="260"
          :aria-label="t('admin.dashboard.analytics.attendanceTitle')"
        />

        <UEmpty
          v-else
          variant="naked"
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
        >
          <template #leading>
            <UIcon
              name="i-lucide-chart-column"
              class="size-7 text-dimmed"
            />
          </template>
        </UEmpty>
      </article>

      <!-- Learners by level -->
      <article
        v-if="loading || showLearners"
        class="surface space-y-4 p-5 lg:col-span-8"
      >
        <header>
          <h4 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.analytics.levelsTitle") }}
          </h4>
        </header>

        <USkeleton
          v-if="loading"
          class="h-56 w-full"
        />

        <UChart
          v-else-if="byLevel.length > 0"
          type="bar"
          :data="byLevel"
          index="level"
          :categories="[{ key: 'learners', label: t('admin.dashboard.analytics.series.learners'), color: 'primary' }]"
          :height="224"
          :legend="false"
          :aria-label="t('admin.dashboard.analytics.levelsTitle')"
        />

        <UEmpty
          v-else
          variant="naked"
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
        >
          <template #leading>
            <UIcon
              name="i-lucide-layers"
              class="size-7 text-dimmed"
            />
          </template>
        </UEmpty>
      </article>

      <!-- Learners by sex -->
      <article
        v-if="loading || showLearners"
        class="surface space-y-4 p-5 lg:col-span-4"
      >
        <header>
          <h4 class="font-semibold text-highlighted">
            {{ t("admin.dashboard.analytics.sexTitle") }}
          </h4>
        </header>

        <USkeleton
          v-if="loading"
          class="mx-auto size-44 rounded-full"
        />

        <UChart
          v-else-if="bySex.length > 0"
          type="donut"
          :data="bySex"
          index="label"
          :categories="[{ key: 'count', label: t('admin.dashboard.analytics.series.learners') }]"
          :height="200"
          :thickness="20"
          :aria-label="t('admin.dashboard.analytics.sexTitle')"
        >
          <template #center>
            <span class="text-2xl font-semibold tabular-nums text-highlighted">{{ learners?.active ?? 0 }}</span>

            <span class="text-xs text-muted">{{ t("admin.dashboard.analytics.series.learners") }}</span>
          </template>
        </UChart>

        <UEmpty
          v-else
          variant="naked"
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
        >
          <template #leading>
            <UIcon
              name="i-lucide-pie-chart"
              class="size-7 text-dimmed"
            />
          </template>
        </UEmpty>
      </article>
    </div>
  </section>
</template>
