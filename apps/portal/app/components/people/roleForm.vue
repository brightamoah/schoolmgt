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
const schools = ref<string[]>([]);
const { institutions } = useCurrentInstitution();
/** Only the schools this person may choose; the server keeps the others. */
const currentSchools = computed<string[]>(() =>
  institutions.value.filter(item => member.institution_ids.includes(item.id)).map(item => item.id));
/** Tenant administrators have every school, and a family's follow from the learners. */
const choosesSchools = computed<boolean>(() =>
  institutions.value.length > 1 && isStaffRole(role.value) && role.value !== "tenant_admin");
const schoolsChanged = computed<boolean>(() =>
  choosesSchools.value && !sameItems(schools.value, currentSchools.value));
/** Taking somebody out of a school they share with one nobody here can see is fine; the rest need a school. */
const schoolMissing = computed<boolean>(() => choosesSchools.value && schools.value.length === 0
  && member.institution_ids.every(id => currentSchools.value.includes(id)));

const { data: catalogue, execute: loadRoles } = useCachedFetch<RoleCatalogueResponse>("/api/people/roles", {
  key: "people-roles",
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
/** The schools each role counts in; an empty list for all the schools of this person. */
const roleSchools = ref<Record<string, string[]>>({});
/** Schools a role can be limited to: those of this person. */
const memberSchools = computed<{ label: string; value: string }[]>(() => {
  const ids = choosesSchools.value
    ? schools.value
    : currentSchools.value;
  return role.value === "tenant_admin"
    ? []
    : institutions.value.filter(item => ids.includes(item.id)).map(item => ({ label: item.name, value: item.id }));
});
function roleName(id: string) {
  return catalogue.value?.data.custom.find(item => item.id === id)?.name
    ?? member.custom_roles.find(item => item.id === id)?.name
    ?? "";
}
const assignments = computed(() => roleIds.value.map(id => ({
  role_id: id,
  institution_ids: (roleSchools.value[id] ?? []).filter(school => memberSchools.value.some(item => item.value === school)),
})));
const rolesChanged = computed<boolean>(() =>
  !sameItems(roleIds.value, currentIds.value)
  || assignments.value.some(item => !sameItems(
    item.institution_ids,
    member.custom_roles.find(held => held.id === item.role_id)?.institution_ids ?? [],
  )));

watch(open, (value) => {
  if (value) {
    role.value = member.role === "integration"
      ? "teacher"
      : member.role;
    roleIds.value = [...currentIds.value];
    roleSchools.value = Object.fromEntries(member.custom_roles.map(item => [
      item.id,
      [...item.institution_ids],
    ]));
    schools.value = [...currentSchools.value];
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
    if (role.value !== member.role || schoolsChanged.value) {
      saved = await $fetch<{ data: Member }>(`/api/people/members/${member.user_id}`, {
        method: "PUT",
        body: {
          ...(role.value === member.role
            ? {}
            : { role: role.value }),
          ...(choosesSchools.value
            ? { institution_ids: schools.value }
            : {}),
        },
      });
      // Shown even when the second step fails, so the list never lags behind the server.
      emit("saved", saved.data);
    }
    if (rolesChanged.value && isStaffRole(role.value)) {
      saved = await $fetch<{ data: Member }>(`/api/people/members/${member.user_id}/roles`, {
        method: "PUT",
        body: { roles: assignments.value },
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

        <PeopleSchoolPicker
          v-if="choosesSchools"
          v-model="schools"
        />

        <div
          v-if="isStaffRole(role) && memberSchools.length > 1 && roleIds.length > 0"
          class="space-y-3"
        >
          <UFormField
            v-for="id in roleIds"
            :key="id"
            :label="t('people.members.roleForm.countsIn', { role: roleName(id) })"
          >
            <USelectMenu
              :model-value="roleSchools[id] ?? []"
              :items="memberSchools"
              value-key="value"
              multiple
              :placeholder="t('people.members.roleForm.allTheirSchools')"
              class="w-full"
              @update:model-value="roleSchools[id] = $event"
            />
          </UFormField>
        </div>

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
            :disabled="schoolMissing || (role === member.role && !rolesChanged && !schoolsChanged)"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
