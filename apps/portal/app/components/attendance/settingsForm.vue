<script lang="ts" setup>
import type { AttendanceSettings, Institution, RegistersPerDay } from "@athena/contracts";
import type { RadioGroupItem } from "@nuxt/ui";

const { institution, settings } = defineProps<{
  institution: Institution;
  settings: AttendanceSettings;
}>();

const emit = defineEmits<{
  saved: [settings: AttendanceSettings];
}>();

type State = {
  registersPerDay: RegistersPerDay;
  editWindowDays: number;
  weekendRegisters: boolean;
  lowAttendancePercent: number;
  notifyAbsences: boolean;
};

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();

function fromSettings(value: AttendanceSettings): State {
  return {
    registersPerDay: value.registers_per_day,
    editWindowDays: value.edit_window_days,
    weekendRegisters: value.weekend_registers,
    lowAttendancePercent: value.low_attendance_percent,
    notifyAbsences: value.notify_absences,
  };
}

const state = reactive<State>(fromSettings(settings));
const saved = ref<string>(JSON.stringify(fromSettings(settings)));
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(() => settings, (value) => {
  Object.assign(state, fromSettings(value));
  saved.value = JSON.stringify(fromSettings(value));
});

const changed = computed<boolean>(() => JSON.stringify(state) !== saved.value);

const registerItems = computed<RadioGroupItem[]>(() => [
  {
    label: t("attendance.settings.once"),
    description: t("attendance.settings.onceHint"),
    value: "once",
  },
  {
    label: t("attendance.settings.twice"),
    description: t("attendance.settings.twiceHint"),
    value: "twice",
  },
]);

async function submit() {
  if (!(await confirmSave())) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const result = await $fetch<{ data: AttendanceSettings }>("/api/attendance/settings", {
      method: "PUT",
      body: {
        institution_id: institution.id,
        registers_per_day: state.registersPerDay,
        edit_window_days: state.editWindowDays,
        weekend_registers: state.weekendRegisters,
        low_attendance_percent: state.lowAttendancePercent,
        notify_absences: state.notifyAbsences,
      },
    });
    saved.value = JSON.stringify(fromSettings(result.data));
    emit("saved", result.data);
    showResult(result);
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("attendance.settings.saveError"));
  }
  finally {
    pending.value = false;
  }
}

useUnsavedChanges(() => changed.value);
</script>

<template>
  <UForm
    :state="state"
    class="space-y-4"
    @submit="submit"
  >
    <UPageCard
      :title="t('attendance.settings.title')"
      :description="t('attendance.settings.description', { school: institution.name })"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        type="submit"
        :label="t('common.save')"
        :loading="pending"
        :disabled="!changed"
        class="w-fit lg:ms-auto"
      />
    </UPageCard>

    <div v-auto-animate>
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errorMessage"
      />
    </div>

    <UPageCard
      variant="subtle"
      :ui="{ container: 'divide-y divide-default gap-0 p-0 sm:p-0' }"
    >
      <UFormField
        :label="t('attendance.settings.registersPerDay')"
        :description="t('attendance.settings.registersPerDayHint')"
        name="registersPerDay"
        required
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
        :ui="{ container: 'w-full sm:max-w-sm' }"
      >
        <URadioGroup
          v-model="state.registersPerDay"
          :items="registerItems"
          variant="card"
        />
      </UFormField>

      <UFormField
        :label="t('attendance.settings.editWindow')"
        :description="t('attendance.settings.editWindowHint')"
        name="editWindowDays"
        required
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
        :ui="{ container: 'w-full sm:max-w-xs' }"
      >
        <UInputNumber
          v-model="state.editWindowDays"
          :placeholder="t('placeholders.days')"
          :min="0"
          :max="60"
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('attendance.settings.weekends')"
        :description="t('attendance.settings.weekendsHint')"
        name="weekendRegisters"
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
      >
        <USwitch
          v-model="state.weekendRegisters"
          :aria-label="t('attendance.settings.weekends')"
        />
      </UFormField>

      <UFormField
        :label="t('attendance.settings.lowAttendance')"
        :description="t('attendance.settings.lowAttendanceHint')"
        name="lowAttendancePercent"
        required
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
        :ui="{ container: 'w-full sm:max-w-xs' }"
      >
        <UInputNumber
          v-model="state.lowAttendancePercent"
          :placeholder="t('placeholders.percent')"
          :min="0"
          :max="100"
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('attendance.settings.notify')"
        :description="t('attendance.settings.notifyHint')"
        name="notifyAbsences"
        class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
      >
        <USwitch
          v-model="state.notifyAbsences"
          :aria-label="t('attendance.settings.notify')"
        />
      </UFormField>
    </UPageCard>
  </UForm>
</template>
