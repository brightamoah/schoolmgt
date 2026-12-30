<script lang="ts" setup>
// Nuxt UI has no timetable; this is a plain table on wide screens and one day at a time on phones.
import type { Activity, NamedItem, ScheduledCourse, SchoolDay, TimeSlot, TimetableEntry } from "@athena/contracts";
import type { TabsItem } from "@nuxt/ui";
import type { TimetableDragState } from "~/composables/useTimetableDrag";
import { activityOccurrences, addDays, isoWeekday, isSchoolHoliday } from "@athena/contracts";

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
  unsaved = [],
  drag = null,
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
  /** `weekday:slot` of lessons with changes that are not saved yet. */
  unsaved?: string[];
  /** A lesson being dragged (`useTimetableDrag`). */
  drag?: TimetableDragState | null;
}>();

const emit = defineEmits<{
  pick: [cell: { weekday: number; slot: TimeSlot; entry: TimetableEntry | null }];
  activity: [activity: Activity];
  /** A lesson moved with the keyboard, by `weekday:slot`. */
  move: [from: string, to: string];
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

const orientation = useTimetableLayout();
const orientationItems = computed<TabsItem[]>(() => [
  {
    label: t("schedule.week.layout.columns"),
    icon: "i-lucide-columns-3",
    value: "columns",
  },
  {
    label: t("schedule.week.layout.rows"),
    icon: "i-lucide-rows-3",
    value: "rows",
  },
]);
const hasActivities = computed<boolean>(() => days.value.some(item => item.activities.length > 0));

/** With a day per row: the days' names, their activities, then a column per period. */
const rowsWidth = computed<string>(() => {
  const slots = day.slots.reduce((sum, slot) => sum + (slot.kind === "lesson"
    ? 7.5
    : 5.5), 0);
  return `${7 + (hasActivities.value
    ? 9
    : 0) + slots}rem`;
});

/** With a day per row, a break is one band down each run of open days. 0: an earlier day drew it. */
function bandSpan(index: number): number {
  if (index > 0 && !days.value[index - 1]?.closure) return 0;
  const end = days.value.findIndex((item, at) => at > index && item.closure);
  return (end === -1
    ? days.value.length
    : end) - index;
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

/** Phones always show one day at a time; there the orientation makes no difference. */
const gridLayouts = computed<{ key: "phone" | "wide"; days: GridDay[] }[]>(() => [
  { key: "phone", days: phoneDays.value },
  ...(orientation.value === "columns"
    ? [
        { key: "wide" as const, days: days.value },
      ]
    : []),
]);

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

function dropTarget(key: string): "free" | "blocked" | null {
  if (drag?.over !== key) return null;
  return drag.blocked
    ? "blocked"
    : "free";
}

const grid = useTemplateRef<HTMLElement>("grid");
/** One square further, skipping breaks. With a day per row the arrows follow what is on screen. */
async function step(weekday: number, slot: TimeSlot, across: number, down: number, rows: boolean) {
  const [dayStep, slotStep] = rows
    ? [down, across]
    : [across, down];
  const lessons = day.slots.filter(item => item.kind === "lesson");
  const nextDay = day.weekdays[day.weekdays.indexOf(weekday) + dayStep];
  const nextSlot = lessons[lessons.findIndex(item => item.id === slot.id) + slotStep];
  if (!nextDay || !nextSlot) return;
  const to = `${nextDay}:${nextSlot.id}`;
  emit("move", `${weekday}:${slot.id}`, to);
  phoneDay.value = nextDay;
  await nextTick();
  // Only one layout is on screen.
  [
    ...grid.value?.querySelectorAll<HTMLElement>(`[data-drop-cell="${to}"]`) ?? [],
  ]
    .find(item => item.offsetParent !== null)
    ?.focus();
}
defineExpose({
  openDay: (weekday: number) => {
    phoneDay.value = weekday;
  },
});

function pick(weekday: number, slot: TimeSlot) {
  emit("pick", { weekday, slot, entry: byCell.value.get(`${weekday}:${slot.id}`) ?? null });
}
</script>

<template>
  <div ref="grid">
    <div class="mb-3 flex gap-1 md:hidden print:hidden">
      <UButton
        v-for="item in days"
        :key="item.weekday"
        :color="item.weekday === phoneDays[0]?.weekday ? 'primary' : 'neutral'"
        :variant="item.weekday === phoneDays[0]?.weekday ? 'solid' : 'ghost'"
        :aria-label="[item.name, item.shortDate].filter(Boolean).join(', ')"
        :aria-pressed="item.weekday === phoneDays[0]?.weekday"
        :data-drag-day="item.weekday"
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

    <UTabs
      v-model="orientation"
      :items="orientationItems"
      :content="false"
      :aria-label="t('schedule.week.layout.label')"
      color="neutral"
      size="xs"
      class="mb-3 ms-auto hidden w-fit md:flex print:hidden"
    />

    <div
      v-if="orientation === 'rows'"
      class="hidden overflow-x-auto surface md:block print:block"
    >
      <table
        class="w-full table-fixed border-collapse text-sm print:min-w-0!"
        :style="{ minWidth: rowsWidth }"
      >
        <colgroup>
          <col class="w-28 print:w-18">

          <col
            v-if="hasActivities"
            class="w-36 print:w-24"
          >

          <col
            v-for="slot in day.slots"
            :key="slot.id"
            :class="slot.kind === 'lesson' ? '' : 'w-22 print:w-15'"
          >
        </colgroup>

        <thead>
          <tr class="border-b border-default">
            <th
              scope="col"
              class="timetable-day sticky start-0 z-1"
            >
              <span class="sr-only">{{ t("schedule.week.day") }}</span>
            </th>

            <th
              v-if="hasActivities"
              scope="col"
              class="px-3 py-3 text-start align-top text-xs font-medium text-muted"
            >
              {{ t("schedule.week.activities") }}
            </th>

            <th
              v-for="slot in day.slots"
              :key="slot.id"
              scope="col"
              class="px-2.5 py-3 text-start align-top font-normal print:px-1.5 print:text-[0.6875rem]"
            >
              <span
                class="block truncate font-medium"
                :class="slot.id === currentSlotId ? 'text-primary' : 'text-default'"
              >{{ slot.name }}</span>

              <span class="block text-xs text-muted tabular-nums print:text-[0.5625rem]">
                {{ formatClockRange(slot.starts_at, slot.ends_at, locale) }}
              </span>

              <UBadge
                v-if="slot.id === currentSlotId"
                :label="t('schedule.week.now')"
                size="sm"
                class="print:hidden"
              />
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="(item, index) in days"
            :key="item.weekday"
            :class="item.isToday ? 'bg-primary/5' : ''"
          >
            <th
              scope="row"
              class="timetable-day sticky start-0 z-1 px-3 py-2 text-start align-top"
              :aria-current="item.isToday ? 'date' : undefined"
            >
              <span
                class="block truncate text-sm font-medium print:text-[0.625rem]"
                :class="item.isToday ? 'text-primary' : 'text-default'"
              >{{ item.name }}</span>

              <span
                v-if="item.dayNumber"
                class="block text-xl font-semibold tracking-tight tabular-nums"
                :class="item.isToday ? 'text-primary' : item.closure ? 'text-dimmed' : 'text-highlighted'"
              >{{ item.dayNumber }}</span>
            </th>

            <td
              v-if="hasActivities"
              class="space-y-1 p-1 align-top"
            >
              <ScheduleActivityPill
                v-for="activity in item.activities"
                :key="activity.id"
                :activity="activity"
                @click="emit('activity', activity)"
              />
            </td>

            <td
              v-if="item.closure"
              :colspan="day.slots.length"
              class="p-1"
            >
              <p
                class="flex min-h-12 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium"
                :class="item.closure === 'holiday' ? 'bg-tone text-tone-strong' : 'bg-muted text-muted'"
                :style="item.closure === 'holiday' ? activityCategoryUi.holiday.style : undefined"
              >
                <UIcon
                  :name="dayClosureIcon[item.closure]"
                  class="size-5"
                />
                {{ item.closureLabel }}
              </p>
            </td>

            <template
              v-for="slot in day.slots"
              v-else
              :key="slot.id"
            >
              <td
                v-if="slot.kind === 'lesson'"
                class="h-19 p-1 align-top"
              >
                <ScheduleLessonCell
                  :lesson="lesson(item.weekday, slot)"
                  :label="`${item.name}, ${slot.name}`"
                  :editable="editable"
                  :unsaved="unsaved.includes(`${item.weekday}:${slot.id}`)"
                  :now="item.isToday && slot.id === currentSlotId"
                  :cell="`${item.weekday}:${slot.id}`"
                  :dragging="drag?.source === `${item.weekday}:${slot.id}`"
                  :target="dropTarget(`${item.weekday}:${slot.id}`)"
                  @pick="pick(item.weekday, slot)"
                  @step="(across, down) => step(item.weekday, slot, across, down, true)"
                />
              </td>

              <td
                v-else-if="bandSpan(index) > 0"
                :rowspan="bandSpan(index)"
                class="relative p-0"
              >
                <p
                  class="absolute inset-1 flex items-center justify-center rounded-md bg-tone text-center text-xs font-medium text-tone-strong print:text-[0.625rem]"
                  :style="slotKindStyle[slot.kind]"
                >
                  {{ t(`schedule.day.kinds.${slot.kind}`) }}
                </p>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-for="layout in gridLayouts"
      :key="layout.key"
      class="overflow-x-auto surface"
      :class="layout.key === 'phone' ? 'md:hidden print:hidden' : 'hidden md:block print:block'"
    >
      <table
        class="w-full table-fixed border-collapse text-sm print:min-w-0!"
        :style="layout.key === 'wide' ? { minWidth: gridWidth(layout.days) } : undefined"
      >
        <colgroup>
          <col :class="layout.key === 'phone' ? 'w-24' : 'w-37'">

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
                  class="print:hidden"
                />
              </span>

              <span class="block text-xs text-muted tabular-nums print:text-[0.5625rem]">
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
                    :class="cell.day.closure === 'holiday' ? 'text-tone-strong' : 'text-dimmed'"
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
                <ScheduleLessonCell
                  :lesson="lesson(cell.day.weekday, slot)"
                  :label="`${cell.day.name}, ${slot.name}`"
                  :editable="editable"
                  :unsaved="unsaved.includes(`${cell.day.weekday}:${slot.id}`)"
                  :now="cell.day.isToday && slot.id === currentSlotId"
                  :cell="`${cell.day.weekday}:${slot.id}`"
                  :dragging="drag?.source === `${cell.day.weekday}:${slot.id}`"
                  :target="dropTarget(`${cell.day.weekday}:${slot.id}`)"
                  @pick="pick(cell.day.weekday, slot)"
                  @step="(across, down) => step(cell.day.weekday, slot, across, down, false)"
                />
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
