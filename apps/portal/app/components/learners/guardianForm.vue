<script lang="ts" setup>
import type { Learner, LearnerGuardian, LearnerResponse } from "@athena/contracts";
import type { GuardianDraft } from "~/utils/guardianDraft";
import { guardianDetails } from "@athena/contracts";
import { uuidv7 } from "@athena/domain-kit";
import { guardianFields } from "~/lib/device/guardianChange";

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
const save = useSaveRequest();
const savedOnDevice = useSavedOnDevice();
const { queuedGuardian, saveGuardian } = useOffline();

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

/** The learner to go on with, or null when it was refused. */
async function add(): Promise<Learner | null> {
  const saved = await save.submit<LearnerResponse>(`guardian:${uuidv7()}`, {
    action: "guardian_add",
    method: "POST",
    path: `/api/learners/${learner.id}/guardians`,
    body: draftToLink(draft.value, country),
    institution_id: learner.institution_id,
    learner_id: learner.id,
    name: learnerFullName(learner),
    detail: draft.value.linkedName ?? `${draft.value.firstName} ${draft.value.lastName}`.trim(),
    open: `/learners/${learner.id}?tab=guardians`,
  });
  if (saved.state === "refused") {
    errorMessage.value = saved.description;
    return null;
  }
  return saved.state === "sent" && saved.result
    ? saved.result.data
    : learner;
}

async function change(current: LearnerGuardian): Promise<Learner | null> {
  const { phone_country: _country, ...person } = draftPerson(draft.value, country);
  const fields = guardianFields({
    ...person,
    ...draftFlags(draft.value),
  });
  const earlier = queuedGuardian(learner.id, current.guardian.id);
  const base = earlier?.payload.base ?? guardianFields(guardianDetails(current));
  const outcome = await saveGuardian({
    learner_id: learner.id,
    guardian_id: current.guardian.id,
    institution_id: learner.institution_id,
    name: `${fields.first_name} ${fields.last_name} · ${learnerFullName(learner)}`,
    base,
    fields,
    country,
  });
  if (!outcome) {
    const result = await $fetch<LearnerResponse>(`/api/learners/${learner.id}/guardians/${current.guardian.id}`, {
      method: "PUT",
      body: {
        ...draftFlags(draft.value),
        guardian: draftPerson(draft.value, country),
        base,
      },
    });
    showResult(result);
    return result.data;
  }
  if (outcome.state === "refused") {
    errorMessage.value = outcome.change.problem?.description ?? t("learners.saveError");
    return null;
  }
  if (outcome.state === "sent") {
    const result = outcome.result as LearnerResponse | null;
    showResult(result);
    return result?.data ?? learner;
  }
  // Somebody else changed the same details: the learner's page asks which are right.
  if (outcome.state === "waiting") savedOnDevice.show();
  return learner;
}

async function submit() {
  if (link && !(await confirmSave(`${link.guardian.first_name} ${link.guardian.last_name}`))) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const saved = link
      ? await change(link)
      : await add();
    if (!saved) return;
    emit("saved", saved);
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
