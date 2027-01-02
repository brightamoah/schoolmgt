<script lang="ts" setup>
import type { ApplicationStatus } from "@athena/contracts";
import type { TimelineItem } from "@nuxt/ui";
import type { ApplicationTimelineEvent } from "~/utils/applications";

const {
  status,
  submittedAt,
  events = [],
  orientation,
} = defineProps<{
  status: ApplicationStatus;
  submittedAt: string;
  events?: readonly ApplicationTimelineEvent[];
  orientation?: "horizontal" | "vertical";
}>();

const { t, locale } = useI18n();
const { isMobile } = useScreen();

const resolvedOrientation = computed<"horizontal" | "vertical">(() =>
  orientation ?? (isMobile.value ? "vertical" : "horizontal"),
);

const timelineColor = computed<"primary" | "success" | "warning" | "error" | "neutral">(() => {
  switch (status) {
    case "accepted":
    case "enrolled":
      return "success";
    case "waitlisted":
      return "warning";
    case "rejected":
      return "error";
    case "declined":
    case "withdrawn":
      return "neutral";
    default:
      return "primary";
  }
});

const stages = computed<ApplicationStatus[]>(() => {
  if (status === "waitlisted") {
    return [
      "submitted",
      "under_review",
      "waitlisted",
      "offered",
      "enrolled",
    ];
  }
  if (status === "rejected") {
    return ["submitted", "under_review", "rejected"];
  }
  if (status === "declined") {
    return [
      "submitted",
      "under_review",
      "offered",
      "declined",
    ];
  }
  if (status === "withdrawn") {
    const reached = new Set<ApplicationStatus>(events.map(event => event.to_status));
    const prior = ([
      "under_review",
      "waitlisted",
      "offered",
      "accepted",
    ] as const)
      .filter(stage => reached.has(stage));
    return ["submitted", ...prior, "withdrawn"];
  }
  return [
    "submitted",
    "under_review",
    "offered",
    "accepted",
    "enrolled",
  ];
});

function dateFor(stage: ApplicationStatus): string | undefined {
  const match = [...events].reverse().find(event => event.to_status === stage);
  if (match) {
    return formatDate(match.created_at, locale.value);
  }
  if (stage === "submitted" && submittedAt) {
    return formatDate(submittedAt, locale.value);
  }
  return undefined;
}

const activeIndex = computed<number>(() => stages.value.indexOf(status));

const items = computed<TimelineItem[]>(() =>
  stages.value.map((stage, index) => {
    const isUpcoming = activeIndex.value !== -1 && index > activeIndex.value;
    const isCurrent = index === activeIndex.value;
    return {
      value: stage,
      title: t(`applications.statuses.${stage}`),
      date: dateFor(stage) ?? (isUpcoming
        ? t("applications.timeline.upcoming")
        : undefined),
      icon: applicationStatusIcon[stage],
      ui: isCurrent
        ? { title: "font-semibold text-highlighted" }
        : isUpcoming
          ? { title: "font-normal text-muted" }
          : undefined,
    };
  }),
);
</script>

<template>
  <UTimeline
    :model-value="status"
    :items="items"
    :color="timelineColor"
    :orientation="resolvedOrientation"
    size="md"
    :ui="{
      wrapper: resolvedOrientation === 'horizontal' ? 'mt-2 pe-4 last:pe-0' : 'mt-1 pb-5 last:pb-0',
      date: 'text-xs text-dimmed tabular-nums',
      title: 'text-sm leading-snug',
    }"
  />
</template>
