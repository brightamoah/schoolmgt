<script lang="ts" setup>
import { UButton } from "#components";

/** One square of a timetable: a lesson, or a free time that can be filled when it is editable. */
const { lesson = null, label, editable = false, unsaved = false, now = false, cell, dragging = false, target = null } = defineProps<{
  lesson?: { title: string; details: string; style: { "--tone": string } } | null;
  /** The day and period, for people who cannot see the grid. */
  label: string;
  editable?: boolean;
  unsaved?: boolean;
  now?: boolean;
  /** `weekday:slot`, so lessons can be dragged from and to it. */
  cell?: string;
  dragging?: boolean;
  /** Something is held over it: it can land here, or it cannot. */
  target?: "free" | "blocked" | null;
}>();
const emit = defineEmits<{ pick: []; step: [days: number, slots: number] }>();

const STEPS: Record<string, [days: number, slots: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Shift and an arrow move a lesson without a mouse. */
function onKeydown(event: KeyboardEvent) {
  const step = STEPS[event.key];
  if (!step || !event.shiftKey || !lesson) return;
  event.preventDefault();
  emit("step", ...step);
}

const { t } = useI18n();
const attributes = computed(() => editable
  ? {
      "color": "neutral" as const,
      "variant": "link" as const,
      "block": true,
      "aria-label": [
        label,
        lesson?.title ?? t("schedule.timetable.addLesson"),
        lesson?.details,
      ].filter(Boolean).join(", "),
      "aria-keyshortcuts": lesson
        ? "Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
        : undefined,
      "data-drop-cell": cell,
      "data-drag-lesson": lesson
        ? cell
        : undefined,
      "onClick": () => emit("pick"),
      onKeydown,
    }
  : {
      title: [lesson?.title, lesson?.details].filter(Boolean).join(" · "),
    });
</script>

<template>
  <component
    :is="editable ? UButton : 'div'"
    v-if="lesson || editable"
    v-bind="attributes"
    class="flex h-full min-h-17 flex-col items-start justify-start gap-0.5 rounded-md px-2.5 py-2 text-start print:px-1.5 print:text-xs"
    :class="[
      lesson ? 'bg-tone-solid' : 'border border-dashed border-accented text-dimmed hover:bg-elevated hover:text-default',
      lesson && editable ? 'hover-tone-solid' : '',
      lesson && editable ? 'cursor-grab select-none' : '',
      lesson && now ? 'ring-2 ring-primary ring-offset-2 ring-offset-default' : '',
      dragging ? 'opacity-40' : '',
      target === 'free' ? 'outline-2 -outline-offset-2 outline-primary' : '',
      target === 'blocked' ? 'cursor-not-allowed outline-2 -outline-offset-2 outline-error' : '',
    ]"
    :style="lesson?.style"
  >
    <template v-if="lesson">
      <span class="line-clamp-2 w-full leading-snug font-semibold wrap-break-word text-ink-highlighted print:text-[0.625rem]">{{ lesson.title }}</span>

      <span class="w-full truncate text-xs font-normal text-ink-highlighted print:text-[0.625rem] print:whitespace-normal">{{ lesson.details }}</span>

      <UBadge
        v-if="unsaved"
        :label="t('schedule.timetable.unsavedBadge')"
        color="warning"
        variant="solid"
        size="sm"
      />
    </template>

    <UIcon
      v-else
      name="i-lucide-plus"
      class="m-auto size-4"
    />
  </component>
</template>
