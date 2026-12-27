<script lang="ts" setup>
import type { SignupRole } from "@athena/contracts";

const { tenantName, signupEnabled } = defineProps<{
  tenantName: string;
  signupEnabled: boolean;
}>();

interface SignupState {
  name: string;
  email: string;
  password: string;
  role: SignupRole;
}

const { t } = useI18n();
const localePath = useLocalePath();
const { host: tenantHost } = useTenant();

const state = reactive<SignupState>({
  name: "",
  email: "",
  password: "",
  role: "learner",
});

const humanCheck = useTemplateRef<{ headers: () => Promise<Record<string, string>> }>("humanCheck");
const pending = ref<boolean>(false);
const resending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);
const resent = ref<boolean>(false);

const roleItems = computed(() => [
  {
    label: t("auth.signup.roleLearner"),
    description: t("auth.signup.roleLearnerHint"),
    value: "learner",
    iconName: "i-lucide-backpack",
  },
  {
    label: t("auth.signup.roleGuardian"),
    description: t("auth.signup.roleGuardianHint"),
    value: "guardian",
    iconName: "i-lucide-users",
  },
]);

async function submit() {
  pending.value = true;
  errorMessage.value = "";

  try {
    await $fetch("/api/auth/signup", {
      method: "POST",
      headers: await humanCheck.value?.headers() ?? {},
      body: {
        name: state.name,
        email: state.email,
        password: state.password,
        role: state.role,
      },
    });

    submitted.value = true;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.signup.error"));
  }
  finally {
    pending.value = false;
  }
}

async function resend() {
  resending.value = true;
  resent.value = false;
  errorMessage.value = "";

  try {
    await $fetch("/api/auth/resend-verification", {
      method: "POST",
      body: { email: state.email },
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

    <template v-if="submitted">
      <AuthResult
        icon="i-lucide-mail-check"
        :title="t('auth.signup.successTitle')"
        :description="t('auth.signup.success', { email: state.email, tenant: tenantName })"
      >
        <UButton
          :label="t('auth.signup.resend')"
          :loading="resending"
          icon="i-lucide-send"
          color="neutral"
          variant="outline"
          @click="resend"
        />

        <UButton
          :label="t('common.backToSignIn')"
          :to="localePath('/auth/login')"
          color="neutral"
          variant="ghost"
          trailing-icon="i-lucide-arrow-right"
        />
      </AuthResult>

      <UAlert
        v-if="resent"
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        :title="t('auth.signup.resent')"
      />
    </template>

    <AuthResult
      v-else-if="!signupEnabled"
      icon="i-lucide-lock"
      color="warning"
      :title="t('auth.signup.disabledTitle')"
      :description="t('auth.signup.disabled', { tenant: tenantName })"
    >
      <UButton
        :label="t('common.backToSignIn')"
        :to="localePath('/auth/login')"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
      />
    </AuthResult>

    <template v-else>
      <UForm
        :state="state"
        class="space-y-4"
        @submit="submit"
      >
        <UFormField
          :label="t('auth.signup.role')"
          name="role"
          required
        >
          <URadioGroup
            :model-value="state.role"
            :items="roleItems"
            variant="card"
            orientation="horizontal"
            indicator="hidden"
            :ui="{
              fieldset: 'grid grid-cols-2 gap-3',
              item: 'items-start px-3.5 py-3 text-left transition-colors duration-200',
              wrapper: 'ms-0 items-start gap-0.5 text-left',
              description: 'text-xs',
            }"
            @update:model-value="value => (state.role = value as SignupRole)"
          >
            <template #label="{ item, modelValue }">
              <span class="flex items-center gap-2 font-medium">
                <UIcon
                  :name="item.iconName"
                  class="size-4 shrink-0 transition-colors"
                  :class="modelValue === item.value ? 'text-primary' : 'text-muted'"
                />

                <span>{{ item.label }}</span>
              </span>
            </template>
          </URadioGroup>
        </UFormField>

        <UFormField
          :label="t('common.fullName')"
          name="name"
          required
        >
          <UInput
            v-model="state.name"
            :placeholder="t('placeholders.fullName')"
            icon="i-lucide-user"
            type="text"
            autocomplete="name"
            size="lg"
            class="w-full"
            required
            minlength="2"
          />
        </UFormField>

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
          <FormPasswordInput
            v-model="state.password"
            :placeholder="t('placeholders.newPassword')"
            autocomplete="new-password"
            :minlength="12"
            size="lg"
          />

          <FormPasswordStrength
            :password="state.password"
            class="mt-2.5"
          />
        </UFormField>

        <FormHumanCheck
          ref="humanCheck"
          action="signup"
        />

        <div class="pt-1">
          <UButton
            type="submit"
            :label="pending ? t('auth.signup.submitting') : t('auth.signup.submit')"
            :loading="pending"
            trailing-icon="i-lucide-arrow-right"
            size="lg"
            block
          />
        </div>
      </UForm>

      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-default pt-4 text-xs text-muted">
        <p>
          {{ t("auth.signup.already") }}
          <ULink
            :to="localePath('/auth/login')"
            class="font-medium text-primary transition-opacity hover:opacity-80"
          >
            {{ t("common.signIn") }}
          </ULink>
        </p>

        <ULink
          :to="localePath('/help')"
          class="transition-colors hover:text-highlighted"
        >
          {{ t("auth.login.needHelp") }}
        </ULink>
      </div>
    </template>
  </div>
</template>
