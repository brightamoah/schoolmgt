<script lang="ts" setup>
import type { AssignableRole, CustomRole, Member, RoleCatalogueResponse } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { assignableRoleSchema, isStaffRole } from "@athena/contracts";

const { member } = defineProps<{
  member: Member;
}>();

const emit = defineEmits<{
  saved: [member: Member];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { user } = useUserSession();
const { run, pending } = useApiAction();

const role = ref<AssignableRole>("teacher");
const roleIds = ref<string[]>([]);

const { data: catalogue, execute: loadRoles } = useFetch<RoleCatalogueResponse>("/api/people/roles", {
  key: "people-roles",
  lazy: true,
  immediate: false,
});

const customItems = computed<SelectMenuItem[]>(() =>
  (catalogue.value?.data.custom ?? []).map((item: CustomRole) => ({
    label: item.name,
    description: item.description ?? undefined,
    value: item.id,
  })),
);

const currentIds = computed<string[]>(() => member.custom_roles.map(item => item.id));
const rolesChanged = computed<boolean>(() =>
  [...roleIds.value].sort().join() !== [...currentIds.value].sort().join());

watch(open, (value) => {
  if (value) {
    role.value = member.role === "integration"
      ? "teacher"
      : member.role;
    roleIds.value = [...currentIds.value];
    void loadRoles();
  }
}, { immediate: true });

const roleItems = computed<SelectMenuItem[]>(() =>
  assignableRoleSchema.options
    .filter(item => item !== "tenant_admin" || user.value?.role === "tenant_admin")
    .map(item => ({
      label: t(`roles.${item}`),
      value: item,
    })),
);

async function submit() {
  if (!(await confirmSave(member.name))) return;
  const result = await run(async () => {
    let saved: { data: Member } = { data: member };
    if (role.value !== member.role) {
      saved = await $fetch<{ data: Member }>(`/api/people/members/${member.user_id}`, {
        method: "PUT",
        body: { role: role.value },
      });
      // Shown even when the second step fails, so the list never lags behind the server.
      emit("saved", saved.data);
    }
    if (rolesChanged.value && isStaffRole(role.value)) {
      saved = await $fetch<{ data: Member }>(`/api/people/members/${member.user_id}/roles`, {
        method: "PUT",
        body: { role_ids: roleIds.value },
      });
    }
    return saved;
  });
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('people.members.roleForm.title')"
    :description="t('people.members.roleForm.description', { name: member.name })"
  >
    <template #body>
      <UForm
        :state="{ role }"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('people.members.roleForm.role')"
          name="role"
          required
        >
          <USelectMenu
            v-model="role"
            :items="roleItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="isStaffRole(role)"
          :label="t('people.members.roleForm.customRoles')"
          :description="t('people.members.roleForm.customRolesHint')"
          name="role_ids"
        >
          <USelectMenu
            v-model="roleIds"
            :items="customItems"
            value-key="value"
            multiple
            :placeholder="t('people.members.roleForm.customRolesPlaceholder')"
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
            :label="t('common.save')"
            :loading="pending"
            :disabled="role === member.role && !rolesChanged"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
