<script lang="ts" setup>
import type { InvitePeopleResponse } from "@athena/contracts";
import type { BatchField, BatchValue } from "~/utils/batchRows";
import { assignableRoleSchema } from "@athena/contracts";

/** Invites one person or a whole team in one request; the emails follow on their own. */
const emit = defineEmits<{ invited: [] }>();
const open = defineModel<boolean>("open", { default: false });

type Row = Record<string, BatchValue>;

const { t } = useI18n();
const { user } = useUserSession();
const { run, pending } = useApiAction();
const form = useTemplateRef<{ keepOnly: (indexes: number[]) => void }>("form");
/** Who was not invited, with the reason; their rows stay in the form. */
const refused = ref<InvitePeopleResponse["data"]["refused"]>([]);
/** Everybody in this form joins the same schools; the one people are working on is chosen first. */
const { institutions, current } = useCurrentInstitution();
const schools = ref<string[]>([]);
const schoolMissing = ref<boolean>(false);
watch(open, (value) => {
  refused.value = [];
  schoolMissing.value = false;
  if (value) {
    schools.value = current.value
      ? [current.value.id]
      : [];
  }
}, { immediate: true });
watch(schools, () => {
  schoolMissing.value = false;
});

const fields = computed<BatchField[]>(() => [
  {
    key: "name",
    label: t("people.invitations.form.name"),
    placeholder: t("placeholders.fullName"),
    required: true,
    maxlength: 120,
  },
  {
    key: "email",
    label: t("people.invitations.form.email"),
    type: "email",
    placeholder: t("placeholders.staffEmail"),
    required: true,
    maxlength: 254,
  },
  {
    key: "role",
    label: t("people.invitations.form.role"),
    type: "select",
    initial: "teacher",
    width: "13rem",
    // Only tenant admins may hand out the tenant admin role; the server enforces the same rule.
    items: assignableRoleSchema.options
      .filter(role => role !== "tenant_admin" || user.value?.role === "tenant_admin")
      .map(role => ({
        label: t(`roles.${role}`),
        value: role,
      })),
  },
]);

async function send(rows: Row[]) {
  schoolMissing.value = institutions.value.length > 1 && schools.value.length === 0
    && rows.some(row => row["role"] !== "tenant_admin");
  if (schoolMissing.value) return;
  refused.value = [];
  const result = await run(() => $fetch<InvitePeopleResponse>("/api/people/invitations", {
    method: "POST",
    body: {
      items: rows.map(row => ({
        name: row["name"],
        email: row["email"],
        role: row["role"],
        institution_ids: schools.value,
      })),
    },
  }));
  if (!result) return;
  if (result.data.invited > 0) emit("invited");
  refused.value = result.data.refused;
  if (refused.value.length === 0) open.value = false;
  else form.value?.keepOnly(refused.value.map(item => item.index));
}
</script>

<template>
  <FormBatchModal
    ref="form"
    v-model:open="open"
    draft="invitations"
    :title="t('people.invitations.invite')"
    :fields="fields"
    :pending="pending"
    :submit-label="t('people.invitations.form.submit')"
    @save="send"
  >
    <template #shared>
      <PeopleSchoolPicker
        v-model="schools"
        :error="schoolMissing ? t('people.schools.required') : undefined"
      />

      <InviteRefusals
        v-if="refused.length > 0"
        :refused="refused"
      />
    </template>
  </FormBatchModal>
</template>
