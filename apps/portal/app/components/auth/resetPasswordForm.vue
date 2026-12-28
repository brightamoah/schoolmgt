<script lang="ts" setup>
const { token, console: forConsole = false } = defineProps<{
  token: string;
  /** For the owner console, whose accounts belong to no school. */
  console?: boolean;
}>();

interface ResetState {
  password: string;
  confirmation: string;
}

const { t } = useI18n();
const localePath = useLocalePath();

const state = reactive<ResetState>({
  password: "",
  confirmation: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);

const mismatch = computed<boolean>(
  () => state.confirmation.length > 0 && state.password !== state.confirmation,
);

async function submit() {
  errorMessage.value = "";

  if (!token) {
    errorMessage.value = t("auth.reset.missingToken");
    return;
  }

  if (state.password !== state.confirmation) {
    errorMessage.value = t("auth.reset.mismatch");
    return;
  }

  pending.value = true;

  try {
    await $fetch(forConsole
      ? "/api/platform/auth/reset-password"
      : "/api/auth/reset-password", {
      method: "POST",
      body: {
        token,
        password: state.password,
      },
    });

    submitted.value = true;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.reset.error"));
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
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage"
    />

    <AuthResult
      v-if="submitted"
      icon="i-lucide-shield-check"
      color="success"
      :title="t('auth.reset.successTitle')"
      :description="t('auth.reset.success')"
    >
      <UButton
        :label="t('auth.reset.signInAgain')"
        :to="localePath(forConsole ? '/console/login' : '/auth/login')"
        trailing-icon="i-lucide-arrow-right"
      />
    </AuthResult>

    <template v-else>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('common.newPassword')"
          name="password"
          required
        >
          <FormPasswordInput
            v-model="state.password"
            :placeholder="t('placeholders.newPassword')"
            autocomplete="new-password"
            :minlength="12"
            size="lg"
          />
        </UFormField>

        <FormPasswordStrength :password="state.password" />

        <UFormField
          :label="t('common.confirmPassword')"
          name="confirmation"
          :error="mismatch ? t('auth.reset.mismatch') : undefined"
          required
        >
          <FormPasswordInput
            v-model="state.confirmation"
            :placeholder="t('placeholders.repeatPassword')"
            autocomplete="new-password"
            :minlength="12"
            size="lg"
          />
        </UFormField>

        <UButton
          type="submit"
          :label="pending ? t('auth.reset.submitting') : t('auth.reset.submit')"
          :loading="pending"
          :disabled="mismatch"
          size="lg"
          block
        />
      </UForm>

      <UButton
        :label="t('common.requestNewLink')"
        :to="localePath(forConsole ? '/console/forgot-password' : '/auth/forgot-password')"
        icon="i-lucide-rotate-ccw"
        color="neutral"
        variant="link"
        class="px-0"
      />
    </template>
  </div>
</template>
