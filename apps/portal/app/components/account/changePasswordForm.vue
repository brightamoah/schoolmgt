<script lang="ts" setup>
interface PasswordState {
  currentPassword: string;
  newPassword: string;
  confirmation: string;
}

const { t } = useI18n();

const state = reactive<PasswordState>({
  currentPassword: "",
  newPassword: "",
  confirmation: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);

async function submit() {
  errorMessage.value = "";

  if (state.newPassword !== state.confirmation) {
    errorMessage.value = t("auth.reset.mismatch");
    return;
  }

  pending.value = true;

  try {
    await $fetch("/api/auth/change-password", {
      method: "POST",
      body: {
        current_password: state.currentPassword,
        new_password: state.newPassword,
      },
    });

    submitted.value = true;
    state.currentPassword = "";
    state.newPassword = "";
    state.confirmation = "";
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("account.password.error"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="submitted"
      color="success"
      variant="subtle"
      :title="t('account.password.success')"
    />

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      :title="errorMessage"
    />

    <UForm
      :state="state"
      class="space-y-5"
      @submit="submit"
    >
      <UFormField
        :label="t('common.currentPassword')"
        name="currentPassword"
        required
      >
        <UInput
          v-model="state.currentPassword"
          icon="i-lucide-lock"
          leading
          type="password"
          autocomplete="current-password"
          class="w-full"
          required
        />
      </UFormField>

      <UFormField
        :label="t('common.newPassword')"
        name="newPassword"
        :help="t('auth.reset.passwordHint')"
        required
      >
        <UInput
          v-model="state.newPassword"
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
        :label="pending ? t('common.saving') : t('account.password.submit')"
        :loading="pending"
      />
    </UForm>

    <UButton
      :label="t('common.backToDashboard')"
      to="/admin/dashboard"
      variant="ghost"
      class="px-0"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
