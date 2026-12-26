<script lang="ts" setup>
import type { AttendanceStatus } from "@athena/contracts";
import type { DropdownMenuItem } from "@nuxt/ui";

const { status, disabled = false, name } = defineProps<{
  status: AttendanceStatus | null;
  disabled?: boolean;
  /** The learner's name, for screen-reader labels. */
  name: string;
}>();

const emit = defineEmits<{
  change: [status: AttendanceStatus];
}>();

const { t } = useI18n();

const moreSelected = computed<boolean>(() => status !== null && MORE_STATUSES.includes(status));

const moreItems = computed<DropdownMenuItem[]>(() =>
  MORE_STATUSES.map(value => ({
    label: t(`attendance.statuses.${value}`),
    icon: attendanceStatusUi[value].icon,
    color: status === value
      ? attendanceStatusUi[value].color
      : undefined,
    onSelect: () => emit("change", value),
  })));
</script>

<template>
  <UFieldGroup
    size="sm"
    :aria-label="t('attendance.register.markFor', { name })"
  >
    <UButton
      v-for="value in QUICK_STATUSES"
      :key="value"
      :icon="attendanceStatusUi[value].icon"
      :color="status === value ? attendanceStatusUi[value].color : 'neutral'"
      :variant="status === value ? 'solid' : 'outline'"
      :disabled="disabled"
      :aria-pressed="status === value"
      :aria-label="t(`attendance.statuses.${value}`)"
      class="transition-colors"
      @click="emit('change', value)"
    >
      <span class="hidden md:inline">{{ t(`attendance.statuses.${value}`) }}</span>
    </UButton>

    <UDropdownMenu
      :items="moreItems"
      :disabled="disabled"
      :content="{ align: 'end' }"
    >
      <UButton
        :icon="moreSelected && status ? attendanceStatusUi[status].icon : 'i-lucide-ellipsis'"
        :color="moreSelected && status ? attendanceStatusUi[status].color : 'neutral'"
        :variant="moreSelected ? 'solid' : 'outline'"
        :disabled="disabled"
        :aria-label="t('attendance.register.more')"
      >
        <span
          v-if="moreSelected && status"
          class="hidden md:inline"
        >{{ t(`attendance.statuses.${status}`) }}</span>
      </UButton>
    </UDropdownMenu>
  </UFieldGroup>
</template>
