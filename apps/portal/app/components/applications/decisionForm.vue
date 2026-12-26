<script lang="ts" setup>
import type { Application, DecideApplicationInput, Institution } from "@athena/contracts";
import { localDate } from "@athena/contracts";

const { application, status, institution } = defineProps<{
  application: Application;
  /** The status to move to. */
  status: DecideApplicationInput["status"];
  institution: Institution;
}>();

const emit = defineEmits<{ saved: [application: Application] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const { run, pending } = useApiAction();
const state = reactive<{ message: string; note: string; expiresOn: string; override: boolean }>({
  message: "",
  note: "",
  expiresOn: "",
  override: false,
});
const today = computed<string>(() => localDate(institution.timezone));

watch(open, (value) => {
  if (value) {
    Object.assign(state, {
      message: "",
      note: "",
      expiresOn: "",
      override: false,
    });
  }
});

async function submit() {
  const result = await run(() => $fetch<{ data: Application }>(`/api/applications/${application.id}/decide`, {
    method: "POST",
    body: {
      institution_id: institution.id,
      status,
      message: state.message,
      note: state.note,
      offer_expires_on: status === "offered" && state.expiresOn
        ? state.expiresOn
        : null,
      override_seats: state.override,
    } satisfies DecideApplicationInput,
  }));
  if (result) {
    open.value = false;
    emit("saved", result.data);
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(`applications.decision.actions.${status}`)"
    :description="application.guardian_email
      ? t('applications.decision.emailed', { email: application.guardian_email })
      : t('applications.decision.notEmailed', { phone: application.guardian_phone })"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <template v-if="status === 'offered'">
          <UFormField
            :label="t('applications.decision.expires')"
            name="expiresOn"
          >
            <FormDatePicker
              v-model="state.expiresOn"
              :min="today"
              clearable
              :aria-label="t('applications.decision.expires')"
            />
          </UFormField>

          <USwitch
            v-model="state.override"
            :label="t('applications.decision.override')"
            :description="t('applications.decision.overrideHint')"
          />
        </template>

        <UFormField
          :label="t('applications.decision.message')"
          :description="t('applications.decision.messageHint')"
          name="message"
        >
          <UTextarea
            v-model="state.message"
            :placeholder="t('placeholders.decisionMessage')"
            :maxlength="1000"
            :rows="3"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('applications.decision.note')"
          :description="t('applications.decision.noteHint')"
          name="note"
        >
          <UTextarea
            v-model="state.note"
            :placeholder="t('placeholders.decisionNote')"
            :maxlength="1000"
            :rows="2"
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
            :label="t(`applications.decision.actions.${status}`)"
            :color="status === 'rejected' || status === 'withdrawn' ? 'error' : 'primary'"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
