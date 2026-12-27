<script lang="ts" setup>
import { UButton } from "#components";

/** One square of a timetable: a lesson, or a free time that can be filled when it is editable. */
const { lesson = null, label, editable = false, unsaved = false, now = false } = defineProps<{
  lesson?: { title: string; details: string; style: { "--tone": string } } | null;
  /** The day and period, for people who cannot see the grid. */
  label: string;
  editable?: boolean;
  unsaved?: boolean;
  now?: boolean;
}>();
const emit = defineEmits<{ pick: [] }>();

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
      "onClick": () => emit("pick"),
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
      lesson ? 'bg-tone' : 'border border-dashed border-accented text-dimmed hover:bg-elevated hover:text-default',
      lesson && editable ? 'hover-tone' : '',
      lesson && now ? 'outline-tone' : '',
    ]"
    :style="lesson?.style"
  >
    <template v-if="lesson">
      <span class="line-clamp-2 w-full leading-snug font-semibold wrap-break-word text-tone-strong print:text-[0.625rem]">{{ lesson.title }}</span>

      <span class="w-full truncate text-xs font-normal text-default print:text-[0.625rem] print:whitespace-normal">{{ lesson.details }}</span>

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
