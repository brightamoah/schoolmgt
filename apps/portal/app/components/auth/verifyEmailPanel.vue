<script lang="ts" setup>
const { token } = defineProps<{
  token: string;
}>();

type VerifyState = "verifying" | "success" | "error";

const { t } = useI18n();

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
  errorMessage.value = "";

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
  <div class="space-y-6">
    <UAlert
      v-if="state === 'verifying'"
      color="info"
      variant="subtle"
      :title="t('auth.verify.verifying')"
    />

    <template v-else-if="state === 'success'">
      <UAlert
        color="success"
        variant="subtle"
        :title="t('auth.verify.success')"
      />

      <UButton
        :label="t('common.signIn')"
        to="/auth/login"
        trailing-icon="i-lucide-arrow-right"
      />
    </template>

    <template v-else>
      <UAlert
        color="error"
        variant="subtle"
        :title="errorMessage"
      />

      <p class="text-sm text-muted">
        {{ t('auth.verify.resendHint') }}
      </p>

      <UForm
        :state="emailState"
        class="space-y-5"
        @submit="resend"
      >
        <UFormField
          :label="t('common.email')"
          name="email"
          required
        >
          <UInput
            v-model="emailState.email"
            type="email"
            autocomplete="email"
            class="w-full"
            required
          />
        </UFormField>

        <UButton
          type="submit"
          :label="t('auth.verify.resend')"
          :loading="resending"
          color="neutral"
          variant="outline"
        />
      </UForm>

      <UAlert
        v-if="resent"
        color="info"
        variant="subtle"
        :title="t('auth.verify.resent')"
      />

      <UButton
        :label="t('common.backToSignIn')"
        to="/auth/login"
        variant="ghost"
        class="px-0"
      />
    </template>
  </div>
</template>
