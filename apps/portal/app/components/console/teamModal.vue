<script lang="ts" setup>
import type { OperatorRole, TeamMember } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { addTeamMemberRequestSchema, signInCodeSchema } from "@athena/contracts";

/** Gives, changes or takes away access. Each needs a fresh code, so an open screen is not enough. */
const { mode, member = null } = defineProps<{
  mode: "add" | "edit" | "remove";
  member?: TeamMember | null;
}>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { run, pending } = useApiAction();

const state = reactive<{ name: string; email: string; role: OperatorRole; code: string }>({
  name: "",
  email: "",
  role: "member",
  code: "",
});
watch(open, (value) => {
  if (value) {
    Object.assign(state, {
      name: "",
      email: "",
      role: member?.role ?? "member",
      code: "",
    });
  }
}, { immediate: true });

const roles = computed<SelectMenuItem[]>(() => (["member", "owner"] as const).map(role => ({
  label: t(`console.roles.${role}`),
  value: role,
})));

const ready = computed<boolean>(() => {
  if (mode === "add") return addTeamMemberRequestSchema.safeParse(state).success;
  return signInCodeSchema.safeParse(state.code).success && (mode === "remove" || state.role !== member?.role);
});

async function submit() {
  if (!ready.value) return;
  const { role, code } = state;
  const url = `/api/platform/team/${member?.id}`;
  const result = await run(() => {
    if (mode === "add") {
      return $fetch("/api/platform/team", {
        method: "POST",
        body: { ...state },
      });
    }
    return mode === "edit"
      ? $fetch(url, {
          method: "PUT",
          body: { role, code },
        })
      : $fetch(url, {
          method: "DELETE",
          body: { code },
        });
  });
  // A code works once, so a new try needs the next one.
  state.code = "";
  if (!result) return;
  emit("saved");
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(`console.team.${mode}.title`, { name: member?.name ?? '' })"
    :description="t(`console.team.${mode}.description`)"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <template v-if="mode === 'add'">
          <UFormField
            :label="t('common.fullName')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.fullName')"
              autocomplete="off"
              :maxlength="120"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('common.email')"
            name="email"
            required
          >
            <UInput
              v-model="state.email"
              type="email"
              icon="i-lucide-mail"
              :placeholder="t('placeholders.email')"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
        </template>

        <UFormField
          v-if="mode !== 'remove'"
          :label="t('console.team.role')"
          :help="t(`console.roleHelp.${state.role}`)"
          name="role"
          required
        >
          <USelectMenu
            v-model="state.role"
            :items="roles"
            value-key="value"
            :search-input="false"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('console.team.code')"
          :help="t('auth.twoFactor.codeHelp')"
          name="code"
          required
        >
          <UInput
            v-model="state.code"
            :placeholder="t('placeholders.authCode')"
            autocomplete="one-time-code"
            :maxlength="16"
            class="w-full"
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
            :label="t(`console.team.${mode}.action`)"
            :color="mode === 'remove' ? 'error' : 'primary'"
            :disabled="!ready"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
