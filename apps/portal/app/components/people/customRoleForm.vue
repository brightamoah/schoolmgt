<script lang="ts" setup>
import type { CustomRole, MembershipRole, Permission } from "@athena/contracts";

/** Creates or edits a custom role, or changes the permissions of a built-in one. */
const { role = null, builtIn = null, start = [] } = defineProps<{
  role?: CustomRole | null;
  builtIn?: MembershipRole | null;
  /** Permissions to begin with: the built-in role's, or those of the role being copied. */
  start?: Permission[];
}>();

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

const name = ref<string>("");
const description = ref<string>("");
const permissions = ref<Permission[]>([]);

watch(open, (value) => {
  if (!value) return;
  name.value = role?.name ?? "";
  description.value = role?.description ?? "";
  permissions.value = [
    ...(role?.permissions ?? start),
  ];
}, { immediate: true });

const title = computed<string>(() => {
  if (builtIn) {
    return t("people.roles.form.builtInTitle", {
      role: t(`roles.${builtIn}`),
    });
  }
  return role
    ? t("people.roles.form.editTitle")
    : t("people.roles.form.createTitle");
});

async function submit() {
  const edited = builtIn
    ? t(`roles.${builtIn}`)
    : role?.name;
  if (edited && !(await confirmSave(edited))) return;
  const result = await run<unknown>(
    () => builtIn
      ? $fetch(`/api/people/roles/built-in/${builtIn}`, {
          method: "PUT",
          body: { permissions: permissions.value },
        })
      : $fetch(role
          ? `/api/people/roles/${role.id}`
          : "/api/people/roles", {
          method: role ? "PUT" : "POST",
          body: { name: name.value, description: description.value, permissions: permissions.value },
        }),
  );
  if (result) {
    emit("saved");
    open.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :description="builtIn ? t('people.roles.form.builtInDescription') : t('people.roles.form.description')"
    :ui="{ content: 'max-w-xl' }"
  >
    <template #body>
      <UForm
        id="custom-role-form"
        :state="{ name, description, permissions }"
        class="space-y-6"
        @submit="submit"
      >
        <template v-if="!builtIn">
          <UFormField
            :label="t('people.roles.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="name"
              :minlength="2"
              :maxlength="60"
              :placeholder="t('people.roles.form.namePlaceholder')"
              required
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('people.roles.form.about')"
            name="description"
          >
            <UTextarea
              v-model="description"
              :placeholder="t('placeholders.roleAbout')"
              :maxlength="240"
              :rows="2"
              class="w-full"
            />
          </UFormField>
        </template>

        <PeoplePermissionPicker v-model="permissions" />
      </UForm>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          :label="t('common.cancel')"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />

        <UButton
          type="submit"
          form="custom-role-form"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!builtIn && permissions.length === 0"
        />
      </div>
    </template>
  </USlideover>
</template>
