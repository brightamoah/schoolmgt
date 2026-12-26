<script lang="ts" setup>
import type { Activity } from "@athena/contracts";

/** The details and the form of an activity, opened from the week, the calendar or a button. */
const { institutionId } = defineProps<{ institutionId: string }>();
const emit = defineEmits<{ changed: [] }>();

const { can } = usePermissions();
const chosen = ref<Activity | null>(null);
const date = ref<string>("");
const detailsOpen = ref<boolean>(false);
const formOpen = ref<boolean>(false);

function show(activity: Activity) {
  chosen.value = activity;
  detailsOpen.value = true;
}

function add(day: string) {
  chosen.value = null;
  date.value = day;
  formOpen.value = true;
}

defineExpose({ show, add });
</script>

<template>
  <div>
    <ScheduleActivityDetails
      v-if="chosen"
      v-model:open="detailsOpen"
      :activity="chosen"
      :can-manage="can('schedule.manage')"
      @edit="formOpen = true"
      @deleted="emit('changed')"
    />

    <ScheduleActivityForm
      v-if="can('schedule.manage')"
      v-model:open="formOpen"
      :institution-id="institutionId"
      :date="date"
      :activity="chosen"
      @saved="emit('changed')"
    />
  </div>
</template>
