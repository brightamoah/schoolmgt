<script lang="ts" setup>
import type { TimelineItem } from "@nuxt/ui";
import type { ApplicationTimelineEvent } from "~/utils/applications";

const {
  events,
  showNotes = false,
  audience = "staff",
} = defineProps<{
  events: readonly ApplicationTimelineEvent[];
  showNotes?: boolean;
  audience?: "staff" | "family";
}>();

const { t, locale } = useI18n();

const ordered = computed<ApplicationTimelineEvent[]>(() => [...events].reverse());

const items = computed<TimelineItem[]>(() =>
  ordered.value.map(event => ({
    value: event.id,
    icon: applicationStatusIcon[event.to_status],
    date: formatDateTime(event.created_at, locale.value),
    title: t(`applications.statuses.${event.to_status}`),
    description: showNotes && event.note
      ? event.note
      : undefined,
    actor: audience === "family"
      ? (event.by_family
          ? t("applications.timeline.byYou")
          : t("applications.timeline.bySchool"))
      : (event.by_family
          ? t("applications.detail.byFamily")
          : t("applications.detail.byStaff")),
    fromLabel: event.from_status
      ? t(`applications.statuses.${event.from_status}`)
      : null,
    status: event.to_status,
  })),
);

const latestColor = computed<"primary" | "success" | "warning" | "error" | "neutral" | "info">(() => {
  const latest = ordered.value[0];
  return latest ? applicationStatusColor[latest.to_status] : "primary";
});
</script>

<template>
  <UTimeline
    v-if="items.length > 0"
    :model-value="items[0]?.value"
    :items="items"
    :color="latestColor"
    orientation="vertical"
    reverse
    size="sm"
    :ui="{
      wrapper: 'mt-0.5 pb-5 last:pb-0',
      date: 'text-xs text-dimmed tabular-nums',
      description: 'mt-1 whitespace-pre-line text-sm text-muted',
    }"
  >
    <template #title="{ item }">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span class="font-medium text-highlighted">
          {{ item.title }}
        </span>

        <span
          v-if="item.fromLabel && audience === 'staff'"
          class="text-xs text-dimmed"
        >
          ({{ t("applications.timeline.fromStatus", { status: item.fromLabel }) }})
        </span>

        <span class="text-xs text-muted">
          · {{ item.actor }}
        </span>
      </div>
    </template>
  </UTimeline>
</template>
