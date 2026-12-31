<script lang="ts" setup>
import type { GuardianDetails } from "@athena/contracts";
import type { GuardianQueued } from "~/composables/useOffline";
import type { GuardianField } from "~/lib/device/guardianChange";
import { resolveGuardian } from "~/lib/device/guardianChange";

/** Two people changed the same details of a guardian. */
const { change } = defineProps<{ change: GuardianQueued }>();
const open = defineModel<boolean>("open", { required: true });

const { t } = useI18n();
const { resolve } = useOffline();

const labels: Record<GuardianField, string> = {
  title: "title",
  first_name: "firstName",
  last_name: "lastName",
  phone: "phone",
  alt_phone: "altPhone",
  email: "email",
  occupation: "occupation",
  address: "address",
  preferred_language: "preferredLanguage",
  relationship: "relationship",
  is_primary: "flags.isPrimary",
  is_emergency_contact: "flags.isEmergencyContact",
  is_fee_payer: "flags.isFeePayer",
  can_pick_up: "flags.canPickUp",
  lives_with: "flags.livesWith",
};

function show(field: GuardianField, values: GuardianDetails): string {
  const value = values[field];
  if (typeof value === "boolean") {
    return t(value
      ? "common.yes"
      : "common.no");
  }
  if (!value) return t("learners.profile.notRecorded");
  if (field === "relationship") return t(`learners.relationships.${value}`);
  return field === "phone" || field === "alt_phone"
    ? formatPhone(value)
    : value;
}

const rows = computed(() => {
  const { conflict } = change;
  return conflict?.fields.map(field => ({
    field,
    label: t(`learners.guardian.${labels[field]}`),
    mine: show(field, conflict.merged),
    theirs: show(field, conflict.theirs),
  })) ?? [];
});

async function save(mine: Set<string>) {
  if (change.conflict) await resolve(change.id, resolveGuardian(toRaw(change.payload), toRaw(change.conflict), mine));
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
