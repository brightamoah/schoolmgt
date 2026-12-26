<script lang="ts" setup>
interface PasswordState {
  currentPassword: string;
  newPassword: string;
  confirmation: string;
}

const emit = defineEmits<{
  changed: [];
}>();

const { t } = useI18n();
const confirm = useConfirm();
const { showResult } = useServerToast();

const state = reactive<PasswordState>({
  currentPassword: "",
  newPassword: "",
  confirmation: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

const mismatch = computed<boolean>(
  () => state.confirmation.length > 0 && state.newPassword !== state.confirmation,
);

async function submit() {
  errorMessage.value = "";

  if (state.newPassword !== state.confirmation) {
    errorMessage.value = t("auth.reset.mismatch");
    return;
  }

  const confirmed = await confirm({
    icon: "i-lucide-lock-keyhole",
    title: t("confirm.password.title"),
    description: t("confirm.password.description"),
    confirmLabel: t("confirm.password.action"),
  });
  if (!confirmed) return;

  pending.value = true;

  try {
    const result = await $fetch("/api/auth/change-password", {
      method: "POST",
      body: {
        current_password: state.currentPassword,
        new_password: state.newPassword,
      },
    });

    state.currentPassword = "";
    state.newPassword = "";
    state.confirmation = "";
    emit("changed");

    showResult(result);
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
  <UForm
    :state="state"
    class="space-y-4"
    @submit="submit"
  >
    <UPageCard
      :title="t('account.password.title')"
      :description="t('account.password.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        type="submit"
        :label="t('account.password.submit')"
        :loading="pending"
        :disabled="mismatch || !state.currentPassword || !state.newPassword"
        class="w-fit lg:ms-auto"
      />
    </UPageCard>

    <div v-auto-animate>
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errorMessage"
      />
    </div>

    <UPageCard
      variant="subtle"
      :ui="{ container: 'gap-y-5 p-5 sm:p-6' }"
    >
      <UFormField
        :label="t('common.currentPassword')"
        name="currentPassword"
        required
      >
        <FormPasswordInput
          v-model="state.currentPassword"
          :placeholder="t('placeholders.currentPassword')"
          autocomplete="current-password"
        />
      </UFormField>

      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField
          :label="t('common.newPassword')"
          name="newPassword"
          required
        >
          <FormPasswordInput
            v-model="state.newPassword"
            :placeholder="t('placeholders.newPassword')"
            autocomplete="new-password"
            :minlength="12"
          />
        </UFormField>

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
          />
        </UFormField>
      </div>

      <FormPasswordStrength :password="state.newPassword" />

      <p class="flex items-center gap-2 text-xs text-muted">
        <UIcon
          name="i-lucide-info"
          class="size-4 shrink-0 text-info"
        />
        {{ t("account.password.signOutNote") }}
      </p>
    </UPageCard>
  </UForm>
</template>
