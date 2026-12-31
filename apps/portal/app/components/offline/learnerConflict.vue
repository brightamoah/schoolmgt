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
    mine: show(field, conflict.merged),
    theirs: show(field, conflict.theirs),
  })) ?? [];
});

async function save(mine: Set<string>) {
  if (change.conflict) await resolve(change.id, resolveLearner(toRaw(change.payload), toRaw(change.conflict), mine));
}
</script>

<template>
  <OfflineFieldConflict
    v-model:open="open"
    :title="t('offline.learnerConflict.title')"
    :description="t('offline.learnerConflict.description', { name: change.payload.name })"
    :rows="rows"
    :save="save"
  />
</template>
