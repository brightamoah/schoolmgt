<script lang="ts" setup>
interface LoginState {
  email: string;
  password: string;
}

const { t } = useI18n();
const { fetch: refreshSession } = useUserSession();
const localePath = useLocalePath();
const { name: tenantName } = useTenant();

const state = reactive<LoginState>({
  email: "",
  password: "",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

async function submit() {
  pending.value = true;
  errorMessage.value = "";

  try {
    await $fetch("/api/auth/login", {
      method: "POST",
      body: {
        email: state.email,
        password: state.password,
      },
    });

    await refreshSession();
    await navigateTo(localePath("/admin/dashboard"));
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.login.error"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="tenantName"
      class="flex items-center gap-2 rounded-lg border border-default bg-muted/20 px-3.5 py-2.5 text-xs text-muted"
    >
      <UIcon
        name="i-lucide-building-2"
        class="size-4 shrink-0 text-primary"
      />

      <span class="font-medium text-highlighted truncate">{{ tenantName }}</span>
    </div>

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

      <UFormField
        :label="t('common.password')"
        name="password"
        required
      >
        <UInput
          v-model="state.password"
          icon="i-lucide-lock"
          leading
          type="password"
          autocomplete="current-password"
          class="w-full"
          required
        />
      </UFormField>

      <UButton
        type="submit"
        :label="pending ? t('auth.login.submitting') : t('auth.login.submit')"
        :loading="pending"
        block
        size="lg"
      />
    </UForm>

    <div class="flex flex-col gap-2.5 text-sm pt-2 border-t border-default">
      <ULink
        to="/auth/forgot-password"
        class="text-primary hover:underline"
      >
        {{ t('auth.login.forgot') }}
      </ULink>

      <p class="text-muted">
        {{ t('auth.login.noAccount') }}
        <ULink
          to="/auth/signup"
          class="text-primary font-medium hover:underline ml-1"
        >
          {{ t('auth.login.createAccount') }}
        </ULink>
      </p>
    </div>
  </div>
</template>
