<script lang="ts" setup>
import type { Learner, LearnerResponse, LearnerStatus } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { isLeavingStatus, learnerStatusSchema } from "@athena/contracts";

const { learner } = defineProps<{
  learner: Learner;
}>();

const emit = defineEmits<{
  saved: [learner: Learner];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const terms = useAcademicTerms();
const save = useSaveRequest();

const status = ref<LearnerStatus>("active");
const effectiveOn = ref<string>(todayIsoDate());
const reason = ref<string>("");
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(open, (value) => {
  if (!value) return;
  status.value = learnerStatusSchema.options.find(option => option !== learner.status) ?? "active";
  effectiveOn.value = todayIsoDate();
  reason.value = "";
  errorMessage.value = "";
}, { immediate: true });

const statusItems = computed<SelectMenuItem[]>(() =>
  learnerStatusSchema.options
    .filter(option => option !== learner.status)
    .map(value => ({
      label: t(`learners.statuses.${value}`),
      value,
    })),
);

const leaving = computed<boolean>(() => isLeavingStatus(status.value));

async function submit() {
  pending.value = true;
  errorMessage.value = "";
  try {
    const saved = await save.submit<LearnerResponse>(`place:${learner.id}`, {
      action: "learner_status",
      method: "POST",
      path: `/api/learners/${learner.id}/status`,
      body: { status: status.value, effective_on: effectiveOn.value || null, reason: reason.value },
      institution_id: learner.institution_id,
      learner_id: learner.id,
      name: learnerFullName(learner),
      detail: t(`learners.statuses.${status.value}`),
      open: `/learners/${learner.id}`,
    });
    if (saved.state === "refused") {
      errorMessage.value = saved.description;
      return;
    }
    emit("saved", saved.state === "sent" && saved.result
      ? saved.result.data
      : learner);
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
    :title="t('learners.status.title')"
    :description="learnerFullName(learner)"
  >
    <template #body>
      <UForm
        :state="{ status, effectiveOn, reason }"
        class="space-y-4"
        @submit="submit"
      >
        <UFormField
          :label="t('learners.status.status')"
          required
        >
          <USelectMenu
            v-model="status"
            :items="statusItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('learners.status.effectiveOn')"
          :help="leaving && learner.current_enrolment ? t('learners.status.leavingHelp', { class: terms.class.toLowerCase() }) : undefined"
        >
          <FormDatePicker
            v-model="effectiveOn"
            :min="learner.admission_date"
            clearable
          />
        </UFormField>

        <UFormField :label="t('learners.status.reason')">
          <UTextarea
            v-model="reason"
            :placeholder="t('placeholders.moveReason')"
            :maxlength="500"
            :rows="2"
            autoresize
            class="w-full"
          />
        </UFormField>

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
            :label="t('learners.status.submit')"
            :color="leaving ? 'error' : 'primary'"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
