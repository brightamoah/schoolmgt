<script lang="ts" setup>
import type { Activity } from "@athena/contracts";

/** One activity in the week or the month, in the colour of its kind. */
const { activity } = defineProps<{ activity: Activity }>();
defineEmits<{ click: [] }>();

const { t, locale } = useI18n();
const time = computed<string>(() => activity.starts_at
  ? formatClock(activity.starts_at, locale.value)
  : "");
</script>

<template>
  <UButton
    color="neutral"
    variant="link"
    size="xs"
    block
    class="hover-tone justify-start gap-1.5 bg-tone px-2 py-1 text-start"
    :style="activityCategoryUi[activity.category].style"
    :title="`${t(`schedule.categories.${activity.category}`)}: ${activity.title}`"
    @click="$emit('click')"
  >
    <UIcon
      :name="activityCategoryUi[activity.category].icon"
      class="size-3.5 shrink-0 text-tone-strong"
    />

    <span class="min-w-0 flex-1 truncate font-medium text-tone-strong">{{ activity.title }}</span>

    <span
      v-if="time"
      class="shrink-0 font-normal text-default tabular-nums"
    >{{ time }}</span>
  </UButton>
</template>
