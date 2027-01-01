<script lang="ts" setup>
import type { Birthday } from "@athena/contracts";
import { addDays } from "@athena/contracts";

const { items, today } = defineProps<{
  items: Birthday[];
  /** Today where the school is. */
  today: string;
}>();

const { t, locale } = useI18n();
const { can } = usePermissions();
const localePath = useLocalePath();

function about(item: Birthday): string {
  return item.kind === "staff"
    ? t("birthdays.staff")
    : [
        item.class_name,
        t("birthdays.turns", { age: item.turns }),
      ].filter(Boolean).join(" · ");
}
function dayName(date: string): string {
  if (date === today) return t("birthdays.today");
  return date === addDays(today, 1)
    ? t("birthdays.tomorrow")
    : formatDayShort(date, locale.value);
}
</script>

<template>
  <ul class="divide-y divide-default">
    <li
      v-for="item in items"
      :key="`${item.kind}-${item.id}`"
      class="flex items-center gap-3 px-5 py-3"
    >
      <LearnersAvatar
        :learner-id="item.id"
        :name="item.name"
        :version="item.kind === 'learner' ? item.photo_version : null"
      />

      <div class="min-w-0 flex-1">
        <ULink
          v-if="item.kind === 'learner' && can('learners.view')"
          :to="localePath(`/learners/${item.id}`)"
          class="block truncate text-sm font-medium text-highlighted"
        >
          {{ item.name }}
        </ULink>

        <p
          v-else
          class="truncate text-sm font-medium text-highlighted"
        >
          {{ item.name }}
        </p>

        <p class="truncate text-xs text-muted">
          {{ about(item) }}
        </p>
      </div>

      <UBadge
        v-if="item.date === today"
        :label="dayName(item.date)"
        icon="i-lucide-cake"
        variant="subtle"
      />

      <span
        v-else
        class="shrink-0 text-sm tabular-nums text-muted"
      >
        {{ dayName(item.date) }}
      </span>
    </li>
  </ul>
</template>
