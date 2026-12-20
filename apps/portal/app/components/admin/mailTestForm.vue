<script lang="ts" setup>
import type { MailDeliveryResult } from "@athena/contracts";

const { defaultEmail } = defineProps<{
  defaultEmail: string;
}>();

const { t } = useI18n();

const state = reactive<{ to: string }>({
  to: defaultEmail,
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const successMessage = ref<string>("");

async function submit() {
  pending.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    const result = await $fetch<{ data: MailDeliveryResult }>("/api/admin/mail-settings/test", {
      method: "POST",
      body: { to: state.to },
    });

    successMessage.value = result.data.delivered
      ? t("admin.mail.testSuccess", { source: result.data.source })
      : t("admin.mail.testLog");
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
  <div class="space-y-6">
    <UAlert
      v-if="successMessage"
      color="success"
      variant="subtle"
      :title="successMessage"
    />

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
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
          icon="i-lucide-mail"
          leading
          type="email"
          class="w-full"
          required
        />
      </UFormField>

      <UButton
        type="submit"
        :label="pending ? t('admin.mail.testing') : t('admin.mail.testSubmit')"
        :loading="pending"
        color="neutral"
        variant="outline"
      />
    </UForm>
  </div>
</template>
