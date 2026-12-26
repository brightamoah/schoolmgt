<script lang="ts" setup>
import type { RegisterSummary } from "@athena/contracts";

const { register } = defineProps<{
  register: RegisterSummary;
}>();

const { t } = useI18n();

/** Not started, being taken (with progress) or submitted (with the day's counts). */
const state = computed<{ label: string; color: "neutral" | "warning" | "success"; icon: string }>(() => {
  if (!register.status) {
    return {
      label: t("attendance.state.notStarted"),
      color: "neutral",
      icon: "i-lucide-circle-dashed",
    };
  }
  if (register.status === "draft") {
    return {
      label: t("attendance.state.draft", { marked: register.marked, expected: register.expected }),
      color: "warning",
      icon: "i-lucide-pencil-line",
    };
  }
  return {
    label: t("attendance.state.submitted"),
    color: "success",
    icon: "i-lucide-circle-check",
  };
});
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    <UBadge
      :label="state.label"
      :color="state.color"
      :icon="state.icon"
      variant="subtle"
    />

    <span
      v-if="register.status === 'submitted'"
      class="text-sm text-muted"
    >
      {{ t("attendance.state.counts", { attended: register.attended, absent: register.absent + register.authorised }) }}
    </span>
  </div>
</template>
