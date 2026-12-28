<script lang="ts" setup>
/** `console` is for the owner console, whose accounts belong to no school. */
const { console: forConsole = false } = defineProps<{ console?: boolean }>();

const { t } = useI18n();
const localePath = useLocalePath();
const loginPath = computed<string>(() => localePath(forConsole
  ? "/console/login"
  : "/auth/login"));

const state = reactive<{ email: string }>({
  email: "",
});

const humanCheck = useTemplateRef<{ headers: () => Promise<Record<string, string>> }>("humanCheck");
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);

async function submit() {
  pending.value = true;
  errorMessage.value = "";

  try {
    await $fetch(forConsole
      ? "/api/platform/auth/forgot-password"
      : "/api/auth/forgot-password", {
      method: "POST",
      headers: await humanCheck.value?.headers() ?? {},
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
      icon="i-lucide-mail-check"
      :title="t('auth.forgot.sentTitle')"
      :description="t('auth.forgot.success', { email: state.email })"
    >
      <UButton
        :label="t('common.backToSignIn')"
        :to="loginPath"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="outline"
      />

      <UButton
        :label="t('auth.forgot.tryAgain')"
        color="neutral"
        variant="ghost"
        @click="submitted = false"
      />
    </AuthResult>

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
            type="email"
            autocomplete="email"
            :placeholder="t('form.emailPlaceholder')"
            size="lg"
            class="w-full"
            required
          />
        </UFormField>

        <FormHumanCheck
          v-if="!forConsole"
          ref="humanCheck"
          action="forgot-password"
        />

        <UButton
          type="submit"
          :label="pending ? t('auth.forgot.submitting') : t('auth.forgot.submit')"
          :loading="pending"
          size="lg"
          block
        />
      </UForm>

      <UButton
        :label="t('common.backToSignIn')"
        :to="loginPath"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="link"
        class="px-0"
      />
    </template>
  </div>
</template>
