<script lang="ts" setup>
const { token } = defineProps<{
  token: string;
}>();

type VerifyState = "verifying" | "success" | "error";

const { t } = useI18n();
const localePath = useLocalePath();

const state = ref<VerifyState>("verifying");
const errorMessage = ref<string>("");
const emailState = reactive<{ email: string }>({ email: "" });
const resent = ref<boolean>(false);
const resending = ref<boolean>(false);

async function verify() {
  if (!token) {
    state.value = "error";
    errorMessage.value = t("auth.verify.missingToken");
    return;
  }

  try {
    await $fetch("/api/auth/verify-email", {
      method: "POST",
      body: { token },
    });

    state.value = "success";
  }
  catch (error) {
    state.value = "error";
    errorMessage.value = messageFromError(error, t("auth.verify.error"));
  }
}

async function resend() {
  resending.value = true;
  resent.value = false;

  try {
    await $fetch("/api/auth/resend-verification", {
      method: "POST",
      body: { email: emailState.email },
    });

    resent.value = true;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.verify.resendError"));
  }
  finally {
    resending.value = false;
  }
}

onMounted(verify);
</script>

<template>
  <div
    v-auto-animate
    class="space-y-6"
  >
    <div
      v-if="state === 'verifying'"
      class="flex items-center gap-3 text-sm text-muted"
      role="status"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-5 animate-spin text-primary"
      />

      {{ t("auth.verify.verifying") }}
    </div>

    <AuthResult
      v-else-if="state === 'success'"
      icon="i-lucide-badge-check"
      color="success"
      :title="t('auth.verify.successTitle')"
      :description="t('auth.verify.success')"
    >
      <UButton
        :label="t('common.signIn')"
        :to="localePath('/auth/login')"
        trailing-icon="i-lucide-arrow-right"
      />
    </AuthResult>

    <template v-else>
      <AuthResult
        icon="i-lucide-link-2-off"
        color="error"
        :title="t('auth.verify.errorTitle')"
        :description="errorMessage"
      />

      <UForm
        :state="emailState"
        class="space-y-4"
        @submit="resend"
      >
        <UFormField
          :label="t('common.email')"
          :description="t('auth.verify.resendHint')"
          name="email"
          required
        >
          <UInput
            v-model="emailState.email"
            icon="i-lucide-mail"
            type="email"
            autocomplete="email"
            :placeholder="t('form.emailPlaceholder')"
            size="lg"
            class="w-full"
            required
          />
        </UFormField>

        <UButton
          type="submit"
          :label="t('auth.verify.resend')"
          :loading="resending"
          icon="i-lucide-send"
          size="lg"
          block
        />
      </UForm>

      <UAlert
        v-if="resent"
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        :title="t('auth.verify.resent')"
      />

      <UButton
        :label="t('common.backToSignIn')"
        :to="localePath('/auth/login')"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="link"
        class="px-0"
      />
    </template>
  </div>
</template>
