<script lang="ts" setup>
import type { MailPurpose, MailSenders } from "@athena/contracts";
import { mailPurposeSchema } from "@athena/contracts";

const { initial, mainEmail, mainReplyTo } = defineProps<{
  initial: MailSenders;
  /** The addresses used where a field is left empty. */
  mainEmail: string;
  mainReplyTo: string | null;
}>();

const emit = defineEmits<{
  saved: [];
}>();

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

type SenderState = Record<MailPurpose, { fromEmail: string; replyTo: string }>;

function toState(senders: MailSenders): SenderState {
  const values = (purpose: MailPurpose) => ({
    fromEmail: senders[purpose].from_email ?? "",
    replyTo: senders[purpose].reply_to ?? "",
  });
  return {
    account: values("account"),
    invitation: values("invitation"),
    admissions: values("admissions"),
  };
}

const state = reactive<SenderState>(toState(initial));

watch(() => initial, value => Object.assign(state, toState(value)), { deep: true });
useUnsavedChanges(() => JSON.stringify(state) !== JSON.stringify(toState(initial)));

async function submit() {
  if (!(await confirmSave())) return;
  const sender = (purpose: MailPurpose) => ({
    from_email: state[purpose].fromEmail,
    reply_to: state[purpose].replyTo,
  });
  const result = await run(() => $fetch("/api/admin/mail-settings/senders", {
    method: "PUT",
    body: {
      account: sender("account"),
      invitation: sender("invitation"),
      admissions: sender("admissions"),
    },
  }));
  if (result) emit("saved");
}
</script>

<template>
  <UForm
    :state="state"
    class="space-y-6"
    @submit="submit"
  >
    <fieldset
      v-for="purpose in mailPurposeSchema.options"
      :key="purpose"
      class="space-y-3 border-b border-default pb-6"
    >
      <legend class="text-base font-semibold text-highlighted">
        {{ t(`admin.mail.purposes.${purpose}.title`) }}
      </legend>

      <p class="text-sm text-muted">
        {{ t(`admin.mail.purposes.${purpose}.description`) }}
      </p>

      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField
          :label="t('admin.mail.fromEmail')"
          :name="`${purpose}.fromEmail`"
        >
          <UInput
            v-model="state[purpose].fromEmail"
            :placeholder="mainEmail"
            icon="i-lucide-mail"
            type="email"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('admin.mail.replyTo')"
          :name="`${purpose}.replyTo`"
        >
          <UInput
            v-model="state[purpose].replyTo"
            :placeholder="mainReplyTo ?? t('placeholders.replyTo')"
            icon="i-lucide-reply"
            type="email"
            class="w-full"
          />
        </UFormField>
      </div>
    </fieldset>

    <div class="flex justify-end">
      <UButton
        type="submit"
        :label="t('admin.mail.sendersSave')"
        :loading="pending"
      />
    </div>
  </UForm>
</template>
