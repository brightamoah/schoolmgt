<script lang="ts" setup>
import type { House } from "@athena/contracts";
import type { LearnerQueued } from "~/composables/useOffline";
import type { LearnerField, LearnerFields } from "~/lib/device/learnerChange";
import { resolveLearner } from "~/lib/device/learnerChange";

/** Two people changed the same details of a learner: a person says which value is right. */
const { change } = defineProps<{ change: LearnerQueued }>();
const open = defineModel<boolean>("open", { required: true });

const { t, locale } = useI18n();
const { resolve } = useOffline();

const choices = ref<Partial<Record<LearnerField, "mine" | "theirs">>>({});
const saving = ref<boolean>(false);
const failed = ref<boolean>(false);

const { data: houseData } = useCachedFetch<{ data: House[] }>("/api/learners/houses", {
  key: () => `learner-houses-${change.payload.institution_id}`,
  query: computed(() => ({ institution_id: change.payload.institution_id })),
});

const labels: Record<LearnerField, string> = {
  first_name: "firstName",
  middle_name: "middleName",
  last_name: "lastName",
  preferred_name: "preferredName",
  date_of_birth: "dateOfBirth",
  sex: "sex",
  nationality: "nationality",
  national_id: "nationalId",
  home_language: "homeLanguage",
  religion: "religion",
  admission_number: "admissionNumber",
  admission_date: "admissionDate",
  residency: "residency",
  house_id: "house",
  exam_index_number: "examIndexGeneric",
  previous_school: "previousSchool",
};

function show(field: LearnerField, values: LearnerFields): string {
  const value = values[field];
  if (!value) return t("learners.profile.notRecorded");
  if (field === "date_of_birth" || field === "admission_date") return formatDay(value, locale.value);
  if (field === "sex") return t(`learners.sex.${value}`);
  if (field === "residency") return t(`learners.residency.${value}`);
  if (field === "nationality") return new Intl.DisplayNames([locale.value], { type: "region" }).of(value) ?? value;
  return field === "house_id"
    ? houseData.value?.data.find(house => house.id === value)?.name ?? t("offline.learnerConflict.otherHouse")
    : value;
}

const rows = computed(() => {
  const { conflict } = change;
  return conflict?.fields.map(field => ({
    field,
    label: t(`learners.form.${labels[field]}`),
    options: [
      {
        value: "mine",
        label: t("offline.learnerConflict.mine"),
        description: show(field, conflict.merged),
      },
      {
        value: "theirs",
        label: t("offline.learnerConflict.theirs"),
        description: show(field, conflict.theirs),
      },
    ],
  })) ?? [];
});
const complete = computed<boolean>(() => rows.value.every(row => choices.value[row.field]));

async function save() {
  if (!change.conflict || !complete.value) return;
  saving.value = true;
  failed.value = false;
  try {
    const mine = new Set(Object.entries(choices.value).filter(([, choice]) => choice === "mine").map(([field]) => field));
    await resolve(change.id, resolveLearner(toRaw(change.payload), toRaw(change.conflict), mine));
    open.value = false;
  }
  catch {
    failed.value = true;
  }
  finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('offline.learnerConflict.title')"
    :description="t('offline.learnerConflict.description', { name: change.payload.name })"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="choices"
        class="space-y-6"
        @submit="save"
      >
        <UAlert
          v-if="failed"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('offline.conflict.failed')"
        />

        <UFormField
          v-for="row in rows"
          :key="row.field"
          :label="row.label"
          required
        >
          <URadioGroup
            :model-value="choices[row.field]"
            :items="row.options"
            variant="card"
            orientation="horizontal"
            :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2', description: 'break-words' }"
            @update:model-value="choices[row.field] = $event as 'mine' | 'theirs'"
          />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('offline.conflict.action')"
            :loading="saving"
            :disabled="!complete"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
