<script lang="ts" setup>
import type { AssignableRole, Invitation } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { assignableRoleSchema, updateInvitationRequestSchema } from "@athena/contracts";

/** Corrects an invitation that was sent: a new link goes out and the old one stops working. */
const { invitation } = defineProps<{ invitation: Invitation }>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { user } = useUserSession();
const { run, pending } = useApiAction();
const confirmSave = useConfirmSave();

const { institutions } = useCurrentInstitution();
const state = reactive<{ name: string; email: string; role: AssignableRole; institution_ids: string[] }>({
  name: "",
  email: "",
  role: "teacher",
  institution_ids: [],
});
/** A family's schools follow from the learner, and tenant administrators have all. */
const choosesSchools = computed<boolean>(() =>
  institutions.value.length > 1 && !invitation.family && state.role !== "tenant_admin");
watch(open, (value) => {
  if (!value) return;
  state.name = invitation.name;
  state.email = invitation.email;
  state.role = invitation.role as AssignableRole;
  state.institution_ids = [...invitation.institution_ids];
}, { immediate: true });

const emailChanged = computed<boolean>(() => state.email.trim().toLowerCase() !== invitation.email);
const changed = computed<boolean>(() =>
  emailChanged.value || state.name.trim() !== invitation.name || state.role !== invitation.role
  || (choosesSchools.value && !sameItems(state.institution_ids, invitation.institution_ids)));

const roles = computed<SelectMenuItem[]>(() => assignableRoleSchema.options
  .filter(role => role !== "tenant_admin" || user.value?.role === "tenant_admin")
  .map(role => ({
    label: t(`roles.${role}`),
    value: role,
  })));

async function submit() {
  const confirmed = await confirmSave(state.name, [
    {
      label: t("people.invitations.edit.sendTo"),
      value: state.email.trim(),
    },
  ]);
  if (!confirmed) return;
  const result = await run(() => $fetch<{ data: Invitation }>(`/api/people/invitations/${invitation.id}`, {
    method: "PUT",
    body: {
      name: state.name,
      email: state.email,
      ...(invitation.family
        ? {}
        : { role: state.role }),
      ...(choosesSchools.value
        ? { institution_ids: state.institution_ids }
        : {}),
    },
  }));
  if (!result) return;
  open.value = false;
  emit("saved");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('people.invitations.edit.title')"
    :description="t('people.invitations.edit.description')"
  >
    <template #body>
      <UForm
        :schema="updateInvitationRequestSchema"
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('people.invitations.form.name')"
          name="name"
          required
        >
          <UInput
            v-model="state.name"
            :placeholder="t('placeholders.fullName')"
            :maxlength="120"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('people.invitations.form.email')"
          name="email"
          required
        >
          <UInput
            v-model="state.email"
            type="email"
            :placeholder="t('placeholders.staffEmail')"
            :maxlength="254"
            autofocus
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="!invitation.family"
          :label="t('people.invitations.form.role')"
          name="role"
          required
        >
          <USelectMenu
            v-model="state.role"
            :items="roles"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <PeopleSchoolPicker
          v-if="choosesSchools"
          v-model="state.institution_ids"
        />

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('people.invitations.edit.submit')"
            icon="i-lucide-send"
            :loading="pending"
            :disabled="!changed || (choosesSchools && state.institution_ids.length === 0)"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
