<script lang="ts" setup>
import type { Member } from "@athena/contracts";
import { localDate } from "@athena/contracts";

const { member } = defineProps<{ member: Member }>();
const emit = defineEmits<{ saved: [member: Member] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

const date = ref<string>("");
watch(open, (value) => {
  if (value) date.value = member.date_of_birth ?? "";
}, { immediate: true });

async function submit() {
  if (!(await confirmSave(member.name))) return;
  const result = await run(() => $fetch<{ data: Member }>(`/api/people/members/${member.user_id}`, {
    method: "PUT",
    body: { date_of_birth: date.value || null },
  }));
  if (!result) return;
  emit("saved", result.data);
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('birthdays.dateOfBirth')"
    :description="member.name"
    :ui="{ content: 'sm:max-w-md' }"
  >
    <template #body>
      <UForm
        :state="{ date }"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('birthdays.dateOfBirth')"
          :help="t('birthdays.privacy')"
        >
          <FormDatePicker
            v-model="date"
            min="1900-01-01"
            :max="localDate('UTC')"
            clearable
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
            :label="t('common.save')"
            :loading="pending"
            :disabled="date === (member.date_of_birth ?? '')"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
