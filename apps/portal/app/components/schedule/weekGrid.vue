<script lang="ts" setup>
// Nuxt UI has no timetable; this is a plain table on wide screens and one day at a time on phones.
import type { Activity, NamedItem, ScheduledCourse, SchoolDay, TimeSlot, TimetableEntry } from "@athena/contracts";
import { activityOccurrences, addDays, isoWeekday, isSchoolHoliday } from "@athena/contracts";
import { UButton } from "#components";

const {
  day,
  entries,
  classes,
  courses,
  teachers,
  show,
  start,
  period = null,
  activities = [],
  today,
  timeZone,
  editable = false,
} = defineProps<{
  day: SchoolDay;
  entries: TimetableEntry[];
  classes: NamedItem[];
  courses: ScheduledCourse[];
  teachers: NamedItem[];
  /** Whose week it is: that part is left out of every lesson. */
  show: "class" | "teacher" | "room";
  /** The Monday to show; without it the grid is a weekly pattern with no dates. */
  start?: string;
  period?: { starts_on: string; ends_on: string } | null;
  activities?: Activity[];
  today?: string;
  /** With `today`, marks the period going on at the school right now. */
  timeZone?: string;
  editable?: boolean;
}>();

const emit = defineEmits<{
  pick: [cell: { weekday: number; slot: TimeSlot; entry: TimetableEntry | null }];
  activity: [activity: Activity];
}>();

const { t, locale } = useI18n();

const names = computed(() => ({
  class: new Map(classes.map(item => [item.id, item.name])),
  course: new Map(courses.map(item => [item.id, item])),
  teacher: new Map(teachers.map(item => [item.id, item.name])),
}));

const byCell = computed(() =>
  new Map(entries.map(entry => [`${entry.weekday}:${entry.slot_id}`, entry])));

/** A real week shows all seven days; the weekly pattern only the days with lessons. */
const days = computed(() => {
  const occurrences = start
    ? activityOccurrences(activities, start, addDays(start, 6))
    : [];

  return (start
    ? [1, 2, 3, 4, 5, 6, 7]
    : day.weekdays).map((weekday) => {
    const date = start
      ? addDays(start, weekday - 1)
      : null;
    const happening = date
      ? occurrences.filter(item => item.starts_on <= date && item.ends_on >= date).map(item => item.activity)
      : [];
    const inTerm = !date || Boolean(period && period.starts_on <= date && period.ends_on >= date);
    const holiday = happening.find(isSchoolHoliday);
    const closure: DayClosure | null = holiday
      ? "holiday"
      : !day.weekdays.includes(weekday)
          ? "weekend"
          : inTerm
            ? null
            : "break";
    return {
      weekday,
      date,
      name: weekdayName(weekday, locale.value),
      shortName: weekdayName(weekday, locale.value, "short"),
      dayNumber: date
        ? Number(date.slice(8))
        : null,
      shortDate: date
        ? formatDayShort(date, locale.value)
        : "",
      isToday: date !== null && date === today,
      activities: happening,
      closure,
      closureLabel: holiday?.title ?? (closure
        ? t(`schedule.closed.${closure}`)
        : ""),
    };
  });
});
type GridDay = (typeof days.value)[number];

/** Fits a laptop without scrolling; the weekend columns are narrower. */
function gridWidth(shown: readonly GridDay[]): string {
  const width = shown.reduce((sum, item) => sum + (item.closure === "weekend"
    ? 6
    : 7.5), 9.25);
  return `${width}rem`;
}

type GridCell = { kind: "closed" | "lesson"; day: GridDay } | { kind: "band"; span: number; day: GridDay };

/**
 * The cells of one row. A closed day is a single cell beside all rows, so it is only in the first;
 * a break is one band across each run of open days.
 */
function rowCells(shown: readonly GridDay[], slot: TimeSlot, index: number): GridCell[] {
  const cells: GridCell[] = [];
  let band: Extract<GridCell, { kind: "band" }> | null = null;
  for (const item of shown) {
    if (item.closure) {
      band = null;
      if (index === 0) cells.push({ kind: "closed", day: item });
    }
    else if (slot.kind === "lesson") {
      cells.push({ kind: "lesson", day: item });
    }
    else if (band) {
      band.span++;
    }
    else {
      band = { kind: "band", span: 1, day: item };
      cells.push(band);
    }
  }
  return cells;
}

const phoneDay = ref<number>(today
  ? isoWeekday(today)
  : 1);
const phoneDays = computed(() => {
  const chosen = days.value.find(item => item.weekday === phoneDay.value) ?? days.value[0];
  return chosen
    ? [chosen]
    : [];
});

/** Only known in the browser: the server's answer would already be old when it arrives. */
const clock = ref<string>("");
let timer: ReturnType<typeof setInterval> | undefined;
function tick() {
  if (timeZone) clock.value = clockIn(timeZone);
}
onMounted(() => {
  tick();
  timer = setInterval(tick, 30_000);
});
onBeforeUnmount(() => clearInterval(timer));
const currentSlotId = computed<string | null>(() => days.value.some(item => item.isToday && !item.closure)
  ? day.slots.find(slot => slot.starts_at <= clock.value && slot.ends_at > clock.value)?.id ?? null
  : null);

function lesson(weekday: number, slot: TimeSlot) {
  const entry = byCell.value.get(`${weekday}:${slot.id}`);
  if (!entry) return null;
  return {
    entry,
    title: names.value.course.get(entry.course_id)?.name ?? "–",
    style: subjectTone(names.value.course.get(entry.course_id)?.tone ?? 0),
    details: [
      show === "class"
        ? null
        : names.value.class.get(entry.class_group_id),
      show === "teacher" || !entry.teacher_user_id
        ? null
        : names.value.teacher.get(entry.teacher_user_id),
      show === "room"
        ? null
        : entry.room,
    ].filter(Boolean).join(" · "),
  };
}

function pick(weekday: number, slot: TimeSlot) {
  emit("pick", { weekday, slot, entry: byCell.value.get(`${weekday}:${slot.id}`) ?? null });
}
</script>

<template>
  <div>
    <div class="mb-3 flex gap-1 md:hidden">
      <UButton
        v-for="item in days"
        :key="item.weekday"
        :color="item.weekday === phoneDays[0]?.weekday ? 'primary' : 'neutral'"
        :variant="item.weekday === phoneDays[0]?.weekday ? 'solid' : 'ghost'"
        :aria-label="[item.name, item.shortDate].filter(Boolean).join(', ')"
        :aria-pressed="item.weekday === phoneDays[0]?.weekday"
        class="min-w-0 flex-1 flex-col gap-0 px-1 py-2"
        @click="phoneDay = item.weekday"
      >
        <span class="max-w-full truncate text-xs">{{ item.shortName }}</span>

        <span
          v-if="item.dayNumber"
          class="text-base font-semibold tabular-nums"
        >{{ item.dayNumber }}</span>

        <UIcon
          v-if="item.closure"
          :name="dayClosureIcon[item.closure]"
          class="size-3.5"
        />
      </UButton>
    </div>

    <div
      v-for="layout in ([{ key: 'phone', days: phoneDays }, { key: 'wide', days }] as const)"
      :key="layout.key"
      class="overflow-x-auto surface"
      :class="layout.key === 'phone' ? 'md:hidden' : 'hidden md:block'"
    >
      <table
        class="w-full table-fixed border-collapse text-sm"
        :style="layout.key === 'wide' ? { minWidth: gridWidth(layout.days) } : undefined"
      >
        <colgroup>
          <col class="w-37">

          <col
            v-for="item in layout.days"
            :key="item.weekday"
            :class="item.closure === 'weekend' && layout.key === 'wide' ? 'w-24' : ''"
          >
        </colgroup>

        <thead :class="layout.key === 'phone' ? 'sr-only' : ''">
          <tr class="border-b border-default">
            <th scope="col">
              <span class="sr-only">{{ t("schedule.week.time") }}</span>
            </th>

            <th
              v-for="item in layout.days"
              :key="item.weekday"
              scope="col"
              class="px-3 py-3 text-start"
              :class="item.isToday ? 'bg-primary/5' : ''"
              :aria-current="item.isToday ? 'date' : undefined"
            >
              <span
                class="block text-xs font-medium"
                :class="item.isToday ? 'text-primary' : 'text-muted'"
              >{{ item.name }}</span>

              <span
                v-if="item.dayNumber"
                class="block text-2xl font-semibold tracking-tight tabular-nums"
                :class="item.isToday ? 'text-primary' : item.closure ? 'text-dimmed' : 'text-highlighted'"
              >{{ item.dayNumber }}</span>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-if="layout.days.some(item => item.activities.length > 0)"
            class="border-b border-default"
          >
            <th
              scope="row"
              class="px-3 py-2.5 text-start align-top text-xs font-medium text-muted"
            >
              {{ t("schedule.week.activities") }}
            </th>

            <td
              v-for="item in layout.days"
              :key="item.weekday"
              class="p-1 align-top"
              :class="item.isToday ? 'bg-primary/5' : ''"
            >
              <div class="space-y-1">
                <ScheduleActivityPill
                  v-for="activity in item.activities"
                  :key="activity.id"
                  :activity="activity"
                  @click="emit('activity', activity)"
                />
              </div>
            </td>
          </tr>

          <tr
            v-for="(slot, index) in day.slots"
            :key="slot.id"
          >
            <th
              scope="row"
              class="px-3 py-2 text-start font-normal"
              :class="slot.kind === 'lesson' ? 'align-top' : 'align-middle'"
            >
              <span class="flex items-center gap-1.5">
                <span
                  class="truncate font-medium"
                  :class="slot.id === currentSlotId ? 'text-primary' : 'text-default'"
                >{{ slot.name }}</span>

                <UBadge
                  v-if="slot.id === currentSlotId"
                  :label="t('schedule.week.now')"
                  size="sm"
                />
              </span>

              <span class="block text-xs text-muted tabular-nums">
                {{ formatClockRange(slot.starts_at, slot.ends_at, locale) }}
              </span>
            </th>

            <template
              v-for="cell in rowCells(layout.days, slot, index)"
              :key="`${cell.kind}-${cell.day.weekday}`"
            >
              <td
                v-if="cell.kind === 'closed'"
                :rowspan="day.slots.length"
                class="relative p-0"
              >
                <div
                  class="absolute inset-1 flex flex-col items-center justify-center gap-2 rounded-md px-2 text-center"
                  :class="cell.day.closure === 'holiday' ? 'bg-tone' : 'bg-muted'"
                  :style="cell.day.closure === 'holiday' ? activityCategoryUi.holiday.style : undefined"
                >
                  <UIcon
                    v-if="cell.day.closure"
                    :name="dayClosureIcon[cell.day.closure]"
                    class="size-6"
                    :class="cell.day.closure === 'holiday' ? 'text-tone' : 'text-dimmed'"
                  />

                  <span
                    class="text-sm font-medium text-pretty"
                    :class="cell.day.closure === 'holiday' ? 'text-tone-strong' : 'text-muted'"
                  >{{ cell.day.closureLabel }}</span>
                </div>
              </td>

              <td
                v-else-if="cell.kind === 'band'"
                :colspan="cell.span"
                class="p-1"
              >
                <p
                  class="rounded-md bg-tone py-1.5 text-center text-xs font-medium text-tone-strong"
                  :style="slotKindStyle[slot.kind]"
                >
                  {{ t(`schedule.day.kinds.${slot.kind}`) }}
                </p>
              </td>

              <td
                v-else
                class="h-19 p-1 align-top"
                :class="cell.day.isToday ? 'bg-primary/5' : ''"
              >
                <template
                  v-for="found in [lesson(cell.day.weekday, slot)]"
                  :key="found?.entry.id ?? 'free'"
                >
                  <component
                    :is="editable ? UButton : 'div'"
                    v-if="found || editable"
                    v-bind="editable
                      ? {
                        'color': 'neutral',
                        'variant': 'link',
                        'block': true,
                        'aria-label': [cell.day.name, slot.name, found?.title ?? t('schedule.timetable.addLesson'), found?.details].filter(Boolean).join(', '),
                        'onClick': () => pick(cell.day.weekday, slot),
                      }
                      : { title: [found?.title, found?.details].filter(Boolean).join(' · ') }"
                    class="flex h-full min-h-17 flex-col items-start justify-start gap-0.5 rounded-md px-2.5 py-2 text-start"
                    :class="[
                      found ? 'bg-tone' : 'border border-dashed border-accented text-dimmed hover:bg-elevated hover:text-default',
                      found && editable ? 'hover-tone' : '',
                      found && cell.day.isToday && slot.id === currentSlotId ? 'outline-tone' : '',
                    ]"
                    :style="found?.style"
                  >
                    <template v-if="found">
                      <span class="line-clamp-2 w-full leading-snug font-semibold text-tone-strong">{{ found.title }}</span>

                      <span class="w-full truncate text-xs font-normal text-toned">{{ found.details }}</span>
                    </template>

                    <UIcon
                      v-else
                      name="i-lucide-plus"
                      class="m-auto size-4"
                    />
                  </component>
                </template>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
