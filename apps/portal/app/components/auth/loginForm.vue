<script lang="ts" setup>
interface LoginState {
  email: string;
  password: string;
}

const { t } = useI18n();
const { fetch: refreshSession } = useUserSession();
const localePath = useLocalePath();
const home = useHomePath();
const { name: tenantName, host: tenantHost } = useTenant();

const state = reactive<LoginState>({
  email: "",
  password: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
/** Set while a code is still needed to finish signing in. */
const challenge = ref<string>("");

async function finish() {
  await refreshSession();
  // Replaces the sign-in page, so the browser's back button does not return to it.
  await navigateTo(home.value, { replace: true });
}

function startAgain(message = "") {
  challenge.value = "";
  state.password = "";
  errorMessage.value = message;
}

async function submit() {
  pending.value = true;
  errorMessage.value = "";

  try {
    const result = await $fetch<{ challenge?: string }>("/api/auth/login", {
      method: "POST",
      body: {
        email: state.email,
        password: state.password,
      },
    });

    if (result.challenge) {
      challenge.value = result.challenge;
      state.password = "";
      return;
    }
    await finish();
  }
  catch (error) {
    // A server fault must not read as a wrong password.
    const status = (error as { status?: number }).status ?? 0;
    const fallback = status >= 400 && status < 500
      ? "auth.login.error"
      : "apiErrors.SERVICE_UNAVAILABLE";
    errorMessage.value = messageFromError(error, t(fallback));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <div
    v-auto-animate
    class="space-y-5"
  >
    <div
      v-if="tenantName || tenantHost"
      class="flex items-center justify-between gap-3 border-b border-default pb-4 text-xs"
    >
      <span class="flex min-w-0 items-center gap-2 text-muted">
        <UIcon
          name="i-lucide-building-2"
          class="size-4 shrink-0 text-primary"
        />

        <span class="truncate font-medium text-highlighted">
          {{ tenantName || t("auth.login.signingInTo") }}
        </span>
      </span>

      <span
        v-if="tenantHost"
        class="shrink-0 text-dimmed"
      >
        {{ tenantHost }}
      </span>
    </div>

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage"
    />

    <AuthSecondStep
      v-if="challenge"
      :challenge="challenge"
      @done="finish"
      @expired="startAgain"
      @back="startAgain()"
    />

    <UForm
      v-else
      :state="state"
      class="space-y-4"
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

      <UFormField
        :label="t('common.password')"
        name="password"
        required
      >
        <template #hint>
          <ULink
            :to="localePath('/auth/forgot-password')"
            class="text-xs font-medium text-primary transition-opacity hover:opacity-80"
          >
            {{ t("auth.login.forgot") }}
          </ULink>
        </template>

        <FormPasswordInput
          v-model="state.password"
          :placeholder="t('placeholders.password')"
          autocomplete="current-password"
          size="lg"
        />
      </UFormField>

      <div class="pt-2">
        <UButton
          type="submit"
          :label="pending ? t('auth.login.submitting') : t('auth.login.submit')"
          :loading="pending"
          trailing-icon="i-lucide-arrow-right"
          size="lg"
          block
        />
      </div>
    </UForm>

    <div
      v-if="!challenge"
      class="flex flex-wrap items-center justify-between gap-4 border-t border-default pt-4 text-xs text-muted"
    >
      <p>
        {{ t("auth.login.noAccount") }}
        <ULink
          :to="localePath('/auth/signup')"
          class="font-medium text-primary transition-opacity hover:opacity-80"
        >
          {{ t("auth.login.createAccount") }}
        </ULink>
      </p>

      <ULink
        :to="localePath('/help')"
        class="transition-colors hover:text-highlighted"
      >
        {{ t("auth.login.needHelp") }}
      </ULink>
    </div>
  </div>
</template>
