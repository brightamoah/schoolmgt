<script lang="ts" setup>
const { t } = useI18n();

const state = reactive<{ email: string }>({
  email: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);

async function submit() {
  pending.value = true;
  errorMessage.value = "";

  try {
    await $fetch("/api/auth/forgot-password", {
      method: "POST",
      body: { email: state.email },
    });

    submitted.value = true;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.forgot.error"));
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
        color="info"
        variant="subtle"
        :title="t('auth.forgot.success', { email: state.email })"
      />

      <UButton
        :label="t('common.backToSignIn')"
        to="/auth/login"
        color="neutral"
        variant="outline"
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
          :label="t('common.email')"
          name="email"
          required
        >
          <UInput
            v-model="state.email"
            icon="i-lucide-mail"
            leading
            type="email"
            autocomplete="email"
            class="w-full"
            required
          />
        </UFormField>

        <UButton
          type="submit"
          :label="pending ? t('auth.forgot.submitting') : t('auth.forgot.submit')"
          :loading="pending"
          block
        />
      </UForm>

      <UButton
        :label="t('common.backToSignIn')"
        to="/auth/login"
        variant="ghost"
        trailing-icon="i-lucide-arrow-right"
        class="px-0"
      />
    </template>
  </div>
</template>
