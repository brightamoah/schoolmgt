<script lang="ts" setup>
import type { AbsenceReason, AbsenceRequest, Institution } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { ABSENCE_BACK_DAYS, absenceReasonSchema, addDays, localDate } from "@athena/contracts";

const { learnerId, institution } = defineProps<{ learnerId: string; institution: Institution }>();

const { t, locale } = useI18n();
const confirm = useConfirm();
const optimistic = useOptimistic();
const { run, pending } = useApiAction();

const url = computed<string>(() => `/api/family/learners/${learnerId}/absences`);
const { data, error, refresh } = useFetch<{ data: AbsenceRequest[] }>(url, {
  method: "GET",
  key: () => `family-absences-${learnerId}`,
  lazy: true,
  server: false,
});
const requests = computed<AbsenceRequest[]>(() => data.value?.data ?? []);

const today = computed<string>(() => localDate(institution.timezone));
const open = ref<boolean>(false);
const state = reactive<{ startsOn: string; endsOn: string; reason: AbsenceReason; note: string }>({
  startsOn: "",
  endsOn: "",
  reason: "illness",
  note: "",
});
function start() {
  Object.assign(state, {
    startsOn: today.value,
    endsOn: today.value,
    reason: "illness",
    note: "",
  });
  open.value = true;
}
watch(() => state.startsOn, (value) => {
  if (value && state.endsOn < value) state.endsOn = value;
});
const reasonItems = computed<SelectMenuItem[]>(() =>
  absenceReasonSchema.options.map(value => ({
    label: t(`attendance.reasons.${value}`),
    value,
  })));
const ready = computed<boolean>(() => Boolean(state.startsOn && state.endsOn) && state.endsOn >= state.startsOn);

async function submit() {
  const result = await run(() => $fetch<{ data: AbsenceRequest }>(url.value, {
    method: "POST",
    body: {
      starts_on: state.startsOn,
      ends_on: state.endsOn,
      reason: state.reason,
      note: state.note,
    },
  }));
  if (!result) return;
  open.value = false;
  await refresh();
}

async function withdraw(request: AbsenceRequest) {
  const confirmed = await confirm({
    type: "delete",
    title: t("family.absences.withdrawTitle"),
    description: absenceDays(request, locale.value),
    confirmLabel: t("family.absences.withdraw"),
  });
  if (!confirmed) return;
  await optimistic(
    data,
    value => ({
      data: value.data.map(item => (item.id === request.id
        ? { ...item, status: "withdrawn" as const }
        : item)),
    }),
    () => $fetch(`${url.value}/${request.id}`, { method: "DELETE" }),
    refresh,
  );
}
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="text-base font-semibold text-highlighted">
        {{ t("family.absences.title") }}
      </h3>

      <UButton
        :label="t('family.absences.report')"
        icon="i-lucide-calendar-off"
        color="neutral"
        variant="outline"
        @click="start"
      />
    </div>

    <AppLoadError
      v-if="error"
      :title="t('attendance.absences.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <AppEmpty
      v-else-if="data && requests.length === 0"
      size="sm"
      icon="i-lucide-calendar-check"
      :title="t('family.absences.empty')"
      :description="t('family.absences.emptyHint')"
      class="surface py-10"
    />

    <ul
      v-else-if="requests.length > 0"
      class="divide-y divide-default surface"
    >
      <li
        v-for="request in requests"
        :key="request.id"
        class="flex items-start justify-between gap-3 px-4 py-3"
      >
        <div class="min-w-0 space-y-0.5 text-sm">
          <p class="font-medium text-highlighted">
            {{ absenceDays(request, locale) }}
          </p>

          <p class="text-muted">
            {{ t(`attendance.reasons.${request.reason}`) }}
          </p>

          <p
            v-if="request.decision_note"
            class="whitespace-pre-line text-default"
          >
            {{ request.decision_note }}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <UBadge
            :label="t(`attendance.absences.statuses.${request.status}`)"
            :color="absenceStatusColor[request.status]"
            variant="subtle"
          />

          <UButton
            v-if="request.status === 'pending'"
            icon="i-lucide-x"
            color="error"
            variant="ghost"
            size="sm"
            :aria-label="t('family.absences.withdraw')"
            @click="withdraw(request)"
          />
        </div>
      </li>
    </ul>

    <UModal
      v-model:open="open"
      :title="t('family.absences.report')"
    >
      <template #body>
        <UForm
          :state="state"
          class="space-y-4"
          @submit="submit"
        >
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              :label="t('family.absences.from')"
              required
            >
              <FormDatePicker
                v-model="state.startsOn"
                :min="addDays(today, -ABSENCE_BACK_DAYS)"
                required
              />
            </UFormField>

            <UFormField
              :label="t('family.absences.to')"
              required
            >
              <FormDatePicker
                v-model="state.endsOn"
                :min="state.startsOn"
                required
              />
            </UFormField>
          </div>

          <UFormField
            :label="t('attendance.register.reason')"
            required
          >
            <USelectMenu
              v-model="state.reason"
              :items="reasonItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField :label="t('attendance.absences.message')">
            <UTextarea
              v-model="state.note"
              :placeholder="t('placeholders.absenceNote')"
              :maxlength="500"
              :rows="3"
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2 pt-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />

            <UButton
              type="submit"
              :label="t('family.absences.send')"
              icon="i-lucide-send"
              :loading="pending"
              :disabled="!ready"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </section>
</template>
