<script lang="ts" setup>
import type { BatchField, BatchValue } from "~/utils/batchRows";
import { assignableRoleSchema } from "@athena/contracts";

/** Invites one person or a whole team. Each gets their own email and their own entry in the audit log. */
const emit = defineEmits<{ invited: [] }>();
const open = defineModel<boolean>("open", { default: false });

type Row = Record<string, BatchValue>;

const { t } = useI18n();
const { user } = useUserSession();
const { show } = useServerToast();
const bulk = useBulkRun<Row>(row => `${row["name"]} · ${row["email"]}`);
const form = useTemplateRef<{ keepOnly: (indexes: number[]) => void }>("form");
const progressOpen = ref<boolean>(false);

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
  progressOpen.value = true;
  await bulk.start(rows, row => $fetch("/api/people/invitations", {
    method: "POST",
    body: { name: row["name"], email: row["email"], role: row["role"] },
  }));
  emit("invited");
  const failed = bulk.failures.value.map(failure => rows.indexOf(failure.item));
  // Stopped half way: those not reached yet stay too.
  const waiting = rows.map((_, index) => index).filter(index => index >= bulk.done.value);
  if (failed.length + waiting.length > 0) {
    form.value?.keepOnly([
      ...failed,
      ...waiting,
    ]);
    return;
  }
  progressOpen.value = false;
  open.value = false;
  show({
    kind: "success",
    title: t("people.invitations.sent.title"),
    description: t("people.invitations.sent.description", { count: rows.length }, rows.length),
  });
}
</script>

<template>
  <div class="contents">
    <FormBatchModal
      ref="form"
      v-model:open="open"
      draft="invitations"
      :title="t('people.invitations.invite')"
      :fields="fields"
      :pending="bulk.running.value"
      :submit-label="t('people.invitations.form.submit')"
      @save="send"
    />

    <UModal
      v-model:open="progressOpen"
      :title="t('people.invitations.sending')"
      :description="t('people.invitations.form.description')"
      :dismissible="false"
      :close="false"
    >
      <template #body>
        <AppBulkProgress
          :done="bulk.done.value"
          :total="bulk.total.value"
          :running="bulk.running.value"
          :failures="bulk.failures.value"
          @stop="bulk.stop()"
          @close="progressOpen = false"
        />
      </template>
    </UModal>
  </div>
</template>
