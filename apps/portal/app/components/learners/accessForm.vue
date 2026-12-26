<script lang="ts" setup>
import type { FamilySubjectType, GrantFamilyAccessInput, GrantFamilyAccessResponse } from "@athena/contracts";

const { subjectType, subjectId, name, email = null } = defineProps<{
  subjectType: FamilySubjectType;
  subjectId: string;
  name: string;
  email?: string | null;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { showResult } = useServerToast();
const state = reactive<{ email: string }>({ email: "" });
const pending = ref<boolean>(false);
const failure = ref<string>("");

watch(open, (value) => {
  if (!value) return;
  state.email = email ?? "";
  failure.value = "";
}, { immediate: true });

async function submit() {
  pending.value = true;
  failure.value = "";
  try {
    const result = await $fetch<GrantFamilyAccessResponse>("/api/learners/access", {
      method: "POST",
      body: { subject_type: subjectType, subject_id: subjectId, email: state.email } satisfies GrantFamilyAccessInput,
    });
    showResult(result);
    open.value = false;
    emit("saved");
  }
  catch (cause) {
    failure.value = messageFromError(cause, t("learners.access.error"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('learners.access.title', { name })"
    :description="t(`learners.access.description.${subjectType}`)"
  >
    <template #body>
      <UForm
        v-auto-animate
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('common.email')"
          :description="t('learners.access.emailHint')"
          name="email"
          required
        >
          <UInput
            v-model="state.email"
            :placeholder="t('placeholders.email')"
            type="email"
            :maxlength="254"
            class="w-full"
          />
        </UFormField>

        <UAlert
          v-if="failure"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="failure"
        />

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('learners.access.action')"
            :loading="pending"
            :disabled="!state.email.trim()"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
