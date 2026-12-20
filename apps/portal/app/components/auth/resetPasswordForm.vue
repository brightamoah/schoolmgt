<script lang="ts" setup>
const { token } = defineProps<{
  token: string;
}>();

interface ResetState {
  password: string;
  confirmation: string;
}

const { t } = useI18n();

const state = reactive<ResetState>({
  password: "",
  confirmation: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);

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
    await $fetch("/api/auth/reset-password", {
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
  <div class="space-y-6">
    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      :title="errorMessage"
    />

    <template v-if="submitted">
      <UAlert
        color="success"
        variant="subtle"
        :title="t('auth.reset.success')"
      />

      <UButton
        :label="t('auth.reset.signInAgain')"
        to="/auth/login"
        trailing-icon="i-lucide-arrow-right"
      />
    </template>

    <template v-else>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('common.newPassword')"
          name="password"
          :help="t('auth.reset.passwordHint')"
          required
        >
          <UInput
            v-model="state.password"
            icon="i-lucide-lock"
            leading
            type="password"
            autocomplete="new-password"
            class="w-full"
            required
            minlength="12"
          />
        </UFormField>

        <UFormField
          :label="t('common.confirmPassword')"
          name="confirmation"
          required
        >
          <UInput
            v-model="state.confirmation"
            icon="i-lucide-lock"
            leading
            type="password"
            autocomplete="new-password"
            class="w-full"
            required
            minlength="12"
          />
        </UFormField>

        <UButton
          type="submit"
          :label="pending ? t('auth.reset.submitting') : t('auth.reset.submit')"
          :loading="pending"
          block
        />
      </UForm>

      <UButton
        :label="t('common.requestNewLink')"
        to="/auth/forgot-password"
        variant="ghost"
        class="px-0"
      />
    </template>
  </div>
</template>
