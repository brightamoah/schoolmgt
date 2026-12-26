<script lang="ts" setup>
import type { AssignableRole, Invitation } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { assignableRoleSchema } from "@athena/contracts";

const emit = defineEmits<{
  invited: [invitation: Invitation];
}>();

const open = defineModel<boolean>("open", { default: false });

interface InviteState {
  name: string;
  email: string;
  role: AssignableRole;
}

const { t } = useI18n();
const { user } = useUserSession();
const { run, pending } = useApiAction();

const state = reactive<InviteState>({ name: "", email: "", role: "teacher" });

watch(open, (value) => {
  if (value) Object.assign(state, { name: "", email: "", role: "teacher" });
});

/** Only tenant admins may hand out the tenant admin role; the server enforces the same rule. */
const roleItems = computed<SelectMenuItem[]>(() =>
  assignableRoleSchema.options
    .filter(role => role !== "tenant_admin" || user.value?.role === "tenant_admin")
    .map(role => ({
      label: t(`roles.${role}`),
      value: role,
    })),
);

async function submit() {
  const result = await run(() => $fetch<{ data: Invitation }>("/api/people/invitations", {
    method: "POST",
    body: { name: state.name, email: state.email, role: state.role },
  }));
  if (result) {
    emit("invited", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('people.invitations.form.title')"
    :description="t('people.invitations.form.description')"
  >
    <template #body>
      <UForm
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
            autocomplete="off"
            :minlength="2"
            :maxlength="120"
            required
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
            :placeholder="t('placeholders.staffEmail')"
            type="email"
            autocomplete="off"
            icon="i-lucide-mail"
            required
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('people.invitations.form.role')"
          :description="t('people.invitations.form.roleHint')"
          name="role"
          required
        >
          <USelectMenu
            v-model="state.role"
            :placeholder="t('placeholders.choose')"
            :items="roleItems"
            value-key="value"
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
            :label="t('people.invitations.form.submit')"
            icon="i-lucide-send"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
