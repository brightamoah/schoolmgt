<script lang="ts" setup>
import type { MailDeliveryResult, MailPurpose } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { mailPurposeSchema } from "@athena/contracts";

const { defaultEmail } = defineProps<{
  defaultEmail: string;
}>();

const { t } = useI18n();

const state = reactive<{ to: string; purpose: MailPurpose }>({
  to: defaultEmail,
  purpose: "account",
});

const purposeItems = computed<SelectMenuItem[]>(() =>
  mailPurposeSchema.options.map(value => ({
    label: t(`admin.mail.purposes.${value}.title`),
    value,
  })));

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const successMessage = ref<string>("");
/** Development only: the message was printed instead of sent. */
const notSent = ref<boolean>(false);

async function submit() {
  pending.value = true;
  errorMessage.value = "";
  successMessage.value = "";
  notSent.value = false;

  try {
    const result = await $fetch<{ data: MailDeliveryResult }>("/api/admin/mail-settings/test", {
      method: "POST",
      body: { to: state.to, purpose: state.purpose },
    });

    if (result.data.delivered) successMessage.value = t("admin.mail.testSuccess", { source: result.data.source });
    else notSent.value = true;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("admin.mail.testError"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <div
    v-auto-animate
    class="space-y-6"
  >
    <UAlert
      v-if="successMessage"
      color="success"
      variant="subtle"
      icon="i-lucide-send"
      :title="successMessage"
    />

    <UAlert
      v-if="notSent"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="t('admin.mail.testLog')"
    />

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage"
    />

    <UForm
      :state="state"
      class="flex flex-col gap-4 sm:flex-row sm:items-end"
      @submit="submit"
    >
      <UFormField
        :label="t('admin.mail.testTo')"
        name="to"
        required
        class="flex-1"
      >
        <UInput
          v-model="state.to"
          :placeholder="t('placeholders.testEmail')"
          icon="i-lucide-mail"
          type="email"
          class="w-full"
          required
        />
      </UFormField>

      <UFormField
        :label="t('admin.mail.testPurpose')"
        name="purpose"
        required
        class="sm:w-56"
      >
        <USelectMenu
          v-model="state.purpose"
          :items="purposeItems"
          value-key="value"
          class="w-full"
        />
      </UFormField>

      <UButton
        type="submit"
        :label="pending ? t('admin.mail.testing') : t('admin.mail.testSubmit')"
        :loading="pending"
        icon="i-lucide-send"
        color="neutral"
        variant="outline"
      />
    </UForm>
  </div>
</template>
