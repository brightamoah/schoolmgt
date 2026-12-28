<script lang="ts" setup>
// UCalendar picks dates and cannot hold events, so the month is a plain grid of Nuxt UI buttons.
import type { Activity, ActivityCategory, Institution, SchoolDay } from "@athena/contracts";
import { activityCategorySchema, activityOccurrences, addDays, DEFAULT_WEEKDAYS, isoWeekday, isSchoolHoliday, localDate, suggestHolidays, weekStart } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const { can } = usePermissions();
const dialogs = useTemplateRef("dialogs");

const MAX_PER_DAY = 3;
const canManage = computed<boolean>(() => can("schedule.manage"));
const today = computed<string>(() => localDate(institution.timezone));
const month = ref<string>(monthStart(today.value));
const categories = ref<ActivityCategory[]>([]);

const from = computed<string>(() => weekStart(month.value));
const to = computed<string>(() => addDays(weekStart(addDays(monthStart(month.value, 1), -1)), 6));

const { data, status, error, refresh } = useFetch<{ data: Activity[] }>("/api/schedule/activities", {
  method: "GET",
  key: () => `schedule-activities-${institution.id}-${month.value}`,
  query: {
    institution_id: computed(() => institution.id),
    from,
    to,
  },
  lazy: true,
});

const { data: dayData } = useFetch<{ data: SchoolDay }>("/api/schedule/day", {
  method: "GET",
  key: () => `schedule-day-${institution.id}`,
  query: {
    institution_id: computed(() => institution.id),
  },
  lazy: true,
});
const weekdays = computed<readonly number[]>(() => dayData.value?.data.weekdays ?? DEFAULT_WEEKDAYS);

const holidaysOpen = ref<boolean>(false);
const knowsHolidays = computed<boolean>(() =>
  suggestHolidays(scheduleCountry(institution), today.value, addDays(today.value, 365)).length > 0);

const allOccurrences = computed(() => activityOccurrences(data.value?.data ?? [], from.value, to.value));
const occurrences = computed(() =>
  allOccurrences.value
    .filter(item => categories.value.length === 0 || categories.value.includes(item.activity.category)));

const days = computed(() => {
  const result = [];
  for (let date = from.value; date <= to.value; date = addDays(date, 1)) {
    const holiday = allOccurrences.value.some(item =>
      item.starts_on <= date && item.ends_on >= date && isSchoolHoliday(item.activity));
    const closure: DayClosure | null = holiday
      ? "holiday"
      : weekdays.value.includes(isoWeekday(date))
        ? null
        : "weekend";
    result.push({
      date,
      closure,
      number: Number(date.slice(8)),
      inMonth: date.slice(0, 7) === month.value.slice(0, 7),
      items: occurrences.value.filter(item => item.starts_on <= date && item.ends_on >= date).map(item => item.activity),
    });
  }
  return result;
});

/** The same month as a list: the only view on phones, and easier to read aloud. */
const agenda = computed(() => occurrences.value.filter(item => item.ends_on >= month.value && item.starts_on < monthStart(month.value, 1)));

const monthLabel = computed<string>(() =>
  new Intl.DateTimeFormat(locale.value, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month.value}T00:00:00Z`)));
function toggleCategory(value: ActivityCategory) {
  categories.value = categories.value.includes(value)
    ? categories.value.filter(item => item !== value)
    : [
        ...categories.value,
        value,
      ];
}

const dayOpen = ref<string>("");
const openDay = computed(() => days.value.find(day => day.date === dayOpen.value) ?? null);
function showActivity(activity: Activity) {
  dayOpen.value = "";
  dialogs.value?.show(activity);
}

function newDate(): string {
  return today.value.startsWith(month.value.slice(0, 7))
    ? today.value
    : month.value;
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap items-center gap-1 sm:w-auto">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          :aria-label="t('schedule.month.previous')"
          @click="month = monthStart(month, -1)"
        />

        <h2 class="min-w-0 flex-1 text-center text-base font-semibold tracking-tight text-highlighted first-letter:uppercase sm:min-w-44 sm:flex-none sm:text-lg">
          {{ monthLabel }}
        </h2>

        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          :aria-label="t('schedule.month.next')"
          @click="month = monthStart(month, 1)"
        />

        <UButton
          v-if="month !== monthStart(today)"
          :label="t('schedule.month.thisMonth')"
          color="neutral"
          variant="outline"
          size="sm"
          @click="month = monthStart(today)"
        />
      </div>

      <div
        v-if="canManage"
        class="flex flex-wrap gap-2"
      >
        <UButton
          v-if="knowsHolidays"
          :label="t('schedule.holidays.add')"
          icon="i-lucide-palmtree"
          color="neutral"
          variant="outline"
          @click="holidaysOpen = true"
        />

        <UButton
          :label="t('schedule.activity.add')"
          icon="i-lucide-plus"
          @click="dialogs?.add(newDate())"
        />
      </div>
    </div>

    <div
      role="group"
      :aria-label="t('schedule.activity.category')"
      class="flex flex-wrap gap-1.5"
    >
      <UButton
        :label="t('schedule.month.allCategories')"
        :color="categories.length === 0 ? 'primary' : 'neutral'"
        :variant="categories.length === 0 ? 'solid' : 'outline'"
        :aria-pressed="categories.length === 0"
        size="sm"
        @click="categories = []"
      />

      <UButton
        v-for="category in activityCategorySchema.options"
        :key="category"
        color="neutral"
        :variant="categories.includes(category) ? 'solid' : 'outline'"
        :aria-pressed="categories.includes(category)"
        size="sm"
        :style="activityCategoryUi[category].style"
        @click="toggleCategory(category)"
      >
        <span class="size-2 rounded-full bg-tone-solid" />
        {{ t(`schedule.categories.${category}`) }}
      </UButton>
    </div>

    <AppLoadError
      v-if="error"
      :title="t('schedule.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="status === 'pending' && !data"
      :rows="6"
    />

    <template v-else>
      <div class="hidden overflow-hidden surface lg:block">
        <div class="grid grid-cols-7 border-b border-default">
          <p
            v-for="weekday in 7"
            :key="weekday"
            class="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-muted"
          >
            {{ weekdayName(weekday, locale) }}

            <UIcon
              v-if="!weekdays.includes(weekday)"
              :name="dayClosureIcon.weekend"
              class="size-3.5 text-dimmed"
            />
          </p>
        </div>

        <div class="-me-px -mb-px grid grid-cols-7">
          <div
            v-for="day in days"
            :key="day.date"
            class="group min-h-32 space-y-1 border-e border-b border-default p-1.5"
            :class="day.closure === 'holiday' ? 'bg-tone' : day.date === today ? 'bg-primary/5' : day.closure || !day.inMonth ? 'bg-muted' : ''"
            :style="day.closure === 'holiday' ? activityCategoryUi.holiday.style : undefined"
          >
            <div class="flex h-6 items-center justify-between">
              <span
                class="flex h-6 min-w-6 items-center justify-center rounded-full text-sm font-medium tabular-nums"
                :class="day.date === today ? 'bg-primary text-inverted' : day.inMonth ? 'text-highlighted' : 'text-dimmed'"
                :aria-current="day.date === today ? 'date' : undefined"
              >{{ day.number }}</span>

              <span
                v-if="day.closure"
                class="sr-only"
              >{{ t(`schedule.closed.${day.closure}`) }}</span>

              <UButton
                v-if="canManage"
                icon="i-lucide-plus"
                color="neutral"
                variant="ghost"
                size="xs"
                :aria-label="t('schedule.month.addOn', { date: formatDay(day.date, locale) })"
                class="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                @click="dialogs?.add(day.date)"
              />
            </div>

            <ScheduleActivityPill
              v-for="activity in day.items.slice(0, MAX_PER_DAY)"
              :key="activity.id"
              :activity="activity"
              @click="showActivity(activity)"
            />

            <UButton
              v-if="day.items.length > MAX_PER_DAY"
              :label="t('schedule.month.moreItems', { count: day.items.length - MAX_PER_DAY })"
              color="neutral"
              variant="link"
              size="xs"
              @click="dayOpen = day.date"
            />
          </div>
        </div>
      </div>

      <section class="space-y-3">
        <h3 class="font-semibold text-highlighted">
          {{ t("schedule.month.list") }}
        </h3>

        <AppEmpty
          v-if="agenda.length === 0"
          icon="i-lucide-calendar-heart"
          :title="t('schedule.month.empty.title')"
          :description="canManage ? t('schedule.month.empty.manager') : t('schedule.month.empty.description')"
          class="surface py-12"
        />

        <ul
          v-else
          class="divide-y divide-default surface"
        >
          <li
            v-for="item in agenda"
            :key="`${item.activity.id}-${item.starts_on}`"
          >
            <UButton
              color="neutral"
              variant="ghost"
              block
              class="justify-start gap-4 rounded-none px-4 py-3 text-start"
              @click="showActivity(item.activity)"
            >
              <span
                class="w-14 shrink-0 rounded-md bg-tone py-1.5 text-center text-tone-strong"
                :style="activityCategoryUi[item.activity.category].style"
              >
                <span class="block text-lg leading-none font-semibold tabular-nums">{{ Number(item.starts_on.slice(8)) }}</span>

                <span class="mt-1 block text-xs leading-none font-medium">{{ weekdayName(isoWeekday(item.starts_on), locale, "short") }}</span>
              </span>

              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold text-highlighted">{{ item.activity.title }}</span>

                <span class="block truncate text-xs font-normal text-muted">
                  {{ [
                    t(`schedule.categories.${item.activity.category}`),
                    item.ends_on !== item.starts_on && `${formatDayShort(item.starts_on, locale)} – ${formatDayShort(item.ends_on, locale)}`,
                    item.activity.starts_at && formatClock(item.activity.starts_at, locale),
                    item.activity.class_name,
                    item.activity.location,
                  ].filter(Boolean).join(" · ") }}
                </span>
              </span>

              <UBadge
                v-if="item.activity.audience === 'staff'"
                :label="t('schedule.audiences.staff')"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </UButton>
          </li>
        </ul>
      </section>
    </template>

    <UModal
      :open="openDay !== null"
      :title="openDay ? formatDay(openDay.date, locale) : ''"
      @update:open="dayOpen = ''"
    >
      <template #body>
        <div class="space-y-1.5">
          <ScheduleActivityPill
            v-for="activity in openDay?.items ?? []"
            :key="activity.id"
            :activity="activity"
            @click="showActivity(activity)"
          />
        </div>
      </template>
    </UModal>

    <ScheduleHolidaysForm
      v-if="canManage && knowsHolidays"
      v-model:open="holidaysOpen"
      :institution="institution"
      @added="refresh()"
    />

    <ScheduleActivityDialogs
      ref="dialogs"
      :institution-id="institution.id"
      @changed="refresh()"
    />
  </div>
</template>
