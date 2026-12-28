<script lang="ts" setup>
import type { Learner, LearnerGuardian, LearnerResponse } from "@athena/contracts";
import type { GuardianDraft } from "~/utils/guardianDraft";

const { learner, link = null, country = null } = defineProps<{
  learner: Learner;
  /** The guardian link to edit; `null` adds a guardian. */
  link?: LearnerGuardian | null;
  country?: string | null;
}>();

const emit = defineEmits<{
  saved: [learner: Learner];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();

const draft = ref<GuardianDraft>(newGuardianDraft());
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(open, (value) => {
  if (!value) return;
  draft.value = link
    ? draftFromLink(link)
    : newGuardianDraft(learner.guardians.length === 0);
  errorMessage.value = "";
}, { immediate: true });

async function submit() {
  if (link && !(await confirmSave(`${link.guardian.first_name} ${link.guardian.last_name}`))) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const result = link
      ? await $fetch<LearnerResponse>(`/api/learners/${learner.id}/guardians/${link.guardian.id}`, {
          method: "PUT",
          body: {
            ...draftFlags(draft.value),
            guardian: draftPerson(draft.value, country),
          },
        })
      : await $fetch<LearnerResponse>(`/api/learners/${learner.id}/guardians`, {
          method: "POST",
          body: draftToLink(draft.value, country),
        });
    showResult(result);
    emit("saved", result.data);
    open.value = false;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("learners.saveError"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="link ? t('learners.guardian.edit') : t('learners.guardian.add')"
    :description="link ? t('learners.guardian.sharedNote') : undefined"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        :state="draft"
        class="space-y-5"
        @submit="submit"
      >
        <LearnersGuardianFields
          v-model="draft"
          :country="country"
          :allow-link="!link"
        />

        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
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
            :label="link ? t('common.save') : t('common.add')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
