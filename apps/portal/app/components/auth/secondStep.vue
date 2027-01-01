<script lang="ts" setup>
/** The second step of signing in, once the password was right. */
const { challenge, url = "/api/auth/two-factor" } = defineProps<{
  challenge: string;
  /** The owner console checks its codes elsewhere. */
  url?: string;
}>();
const emit = defineEmits<{
  done: [];
  /** The sign-in ran out of time or tries: start again with the password. */
  expired: [message: string];
  back: [];
}>();

const { t } = useI18n();

const recovery = ref<boolean>(false);
const digits = ref<number[]>([]);
const recoveryCode = ref<string>("");
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

const code = computed<string>(() => (recovery.value
  ? recoveryCode.value.trim()
  : digits.value.join("")));

async function submit() {
  if (pending.value || code.value.length < 6) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    await $fetch(url, {
      method: "POST",
      body: { challenge, code: code.value },
    });
    // Keeps loading until the page that follows has replaced this one.
    emit("done");
  }
  catch (error) {
    const message = messageFromError(error, t("auth.twoFactor.error"));
    if ((error as { status?: number }).status === 401) {
      emit("expired", message);
      return;
    }
    errorMessage.value = message;
    digits.value = [];
    recoveryCode.value = "";
    pending.value = false;
  }
}

function toggle() {
  recovery.value = !recovery.value;
  errorMessage.value = "";
  digits.value = [];
  recoveryCode.value = "";
}
</script>

<template>
  <UForm
    :state="{ code }"
    class="space-y-5"
    @submit="submit"
  >
    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage"
    />

    <UFormField
      :label="recovery ? t('auth.twoFactor.recoveryCode') : t('auth.twoFactor.code')"
      :help="recovery ? t('auth.twoFactor.recoveryHelp') : t('auth.twoFactor.appHelp')"
      required
    >
      <UInput
        v-if="recovery"
        v-model="recoveryCode"
        :placeholder="t('placeholders.recoveryCode')"
        autocomplete="off"
        :maxlength="16"
        size="lg"
        autofocus
        class="w-full"
      />

      <UPinInput
        v-else
        v-model="digits"
        :length="6"
        type="number"
        otp
        autofocus
        size="xl"
        @complete="submit"
      />
    </UFormField>

    <UButton
      type="submit"
      :label="t('auth.twoFactor.submit')"
      :loading="pending"
      :disabled="code.length < 6"
      size="lg"
      block
    />

    <div class="flex flex-wrap justify-between gap-2">
      <UButton
        :label="recovery ? t('auth.twoFactor.useApp') : t('auth.twoFactor.useRecovery')"
        variant="link"
        size="sm"
        class="px-0"
        @click="toggle"
      />

      <UButton
        :label="t('auth.twoFactor.back')"
        color="neutral"
        variant="link"
        size="sm"
        class="px-0"
        @click="emit('back')"
      />
    </div>
  </UForm>
</template>
