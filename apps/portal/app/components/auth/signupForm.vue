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

const state = reactive<SignupState>({
  name: "",
  email: "",
  password: "",
  role: "learner",
});

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const submitted = ref<boolean>(false);
const resent = ref<boolean>(false);

const roleItems = computed(() => [
  {
    label: t("auth.signup.roleLearner"),
    value: "learner",
  },
  {
    label: t("auth.signup.roleGuardian"),
    value: "guardian",
  },
]);

async function submit() {
  pending.value = true;
  errorMessage.value = "";

  try {
    await $fetch("/api/auth/signup", {
      method: "POST",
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
        :title="t('auth.signup.successTitle')"
        :description="t('auth.signup.success', { email: state.email, tenant: tenantName })"
      />

      <UAlert
        v-if="resent"
        color="info"
        variant="subtle"
        :title="t('auth.signup.resent')"
      />

      <div class="flex flex-wrap items-center gap-3">
        <UButton
          :label="t('auth.signup.resend')"
          color="neutral"
          variant="outline"
          icon="i-lucide-mail"
          @click="resend"
        />

        <UButton
          :label="t('common.backToSignIn')"
          to="/auth/login"
          variant="ghost"
          trailing-icon="i-lucide-arrow-right"
        />
      </div>
    </template>

    <template v-else-if="!signupEnabled">
      <UAlert
        color="warning"
        variant="subtle"
        :title="t('auth.signup.disabled', { tenant: tenantName })"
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
          :label="t('common.fullName')"
          name="name"
          required
        >
          <UInput
            v-model="state.name"
            icon="i-lucide-user"
            leading
            type="text"
            autocomplete="name"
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
            leading
            type="email"
            autocomplete="email"
            class="w-full"
            required
          />
        </UFormField>

        <UFormField
          :label="t('auth.signup.role')"
          name="role"
          required
        >
          <USelect
            :model-value="state.role"
            :items="roleItems"
            class="w-full"
            @update:model-value="value => (state.role = value as SignupRole)"
          />
        </UFormField>

        <UFormField
          :label="t('common.password')"
          name="password"
          :help="t('auth.signup.passwordHint')"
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

        <UButton
          type="submit"
          :label="pending ? t('auth.signup.submitting') : t('auth.signup.submit')"
          :loading="pending"
          block
        />
      </UForm>

      <p class="text-sm text-muted">
        {{ t('auth.signup.already') }}
        <ULink
          to="/auth/login"
          class="text-primary"
        >
          {{ t('common.signIn') }}
        </ULink>
      </p>
    </template>
  </div>
</template>
