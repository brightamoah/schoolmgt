<script lang="ts" setup>
import type { InvitationPreview } from "@athena/contracts";

const { token } = defineProps<{
  token: string;
}>();

type Step = "checking" | "invalid" | "form" | "done";

const { t, locale } = useI18n();
const localePath = useLocalePath();

const step = ref<Step>("checking");
const preview = ref<InvitationPreview | null>(null);
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const state = reactive({ name: "", password: "", confirmation: "" });

const schoolNames = computed<string>(() => new Intl.ListFormat(locale.value).format(preview.value?.school_names ?? []));
const mismatch = computed<boolean>(() =>
  state.confirmation.length > 0 && state.password !== state.confirmation,
);

onMounted(async () => {
  if (!token) {
    step.value = "invalid";
    return;
  }
  try {
    const result = await $fetch<{ data: InvitationPreview }>("/api/auth/invitation/preview", {
      method: "POST",
      body: { token },
    });
    preview.value = result.data;
    state.name = result.data.name;
    step.value = "form";
  }
  catch {
    step.value = "invalid";
  }
});

async function submit() {
  if (!preview.value || mismatch.value) return;
  errorMessage.value = "";
  pending.value = true;

  try {
    await $fetch("/api/auth/invitation/accept", {
      method: "POST",
      body: preview.value.needs_password
        ? { token, name: state.name, password: state.password }
        : { token },
    });
    step.value = "done";
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.acceptInvite.error"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <div v-auto-animate>
    <div
      v-if="step === 'checking'"
      key="checking"
      class="space-y-4"
      role="status"
    >
      <USkeleton class="h-16 rounded-lg" />

      <USkeleton class="h-10 rounded-lg" />

      <USkeleton class="h-10 rounded-lg" />

      <span class="sr-only">{{ t("auth.acceptInvite.checking") }}</span>
    </div>

    <AuthResult
      v-else-if="step === 'invalid'"
      key="invalid"
      icon="i-lucide-link-2-off"
      color="warning"
      :title="t('auth.acceptInvite.invalid.title')"
      :description="t('auth.acceptInvite.invalid.description')"
    >
      <UButton
        :label="t('common.backToSignIn')"
        :to="localePath('/auth/login')"
        color="neutral"
        variant="outline"
      />
    </AuthResult>

    <AuthResult
      v-else-if="step === 'done' && preview"
      key="done"
      icon="i-lucide-circle-check"
      color="success"
      :title="t('auth.acceptInvite.accepted.title')"
      :description="t('auth.acceptInvite.accepted.description', { email: preview.email })"
    >
      <UButton
        :label="t('common.signIn')"
        :to="localePath('/auth/login')"
        trailing-icon="i-lucide-arrow-right"
      />
    </AuthResult>

    <div
      v-else-if="preview"
      key="form"
      class="space-y-6"
    >
      <div class="space-y-1.5 border-b border-default pb-6">
        <p class="text-lg font-semibold tracking-tight text-highlighted">
          {{ t("auth.acceptInvite.heading", { tenant: schoolNames }) }}
        </p>

        <p class="text-sm text-muted">
          {{ t("auth.acceptInvite.role", { role: t(`roles.${preview.role}`) }) }}
        </p>
      </div>

      <div v-auto-animate>
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />
      </div>

      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('common.email')"
          name="email"
        >
          <UInput
            :model-value="preview.email"
            icon="i-lucide-mail"
            size="lg"
            disabled
            class="w-full"
          />
        </UFormField>

        <template v-if="preview.needs_password">
          <p class="text-sm text-muted">
            {{ t("auth.acceptInvite.setPassword") }}
          </p>

          <UFormField
            :label="t('common.fullName')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.fullName')"
              autocomplete="name"
              icon="i-lucide-user"
              :minlength="2"
              :maxlength="120"
              size="lg"
              required
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('common.newPassword')"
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
              class="mt-3"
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
              size="lg"
            />
          </UFormField>
        </template>

        <p
          v-else
          class="text-sm leading-relaxed text-muted"
        >
          {{ t("auth.acceptInvite.existingAccount", { email: preview.email }) }}
        </p>

        <UButton
          type="submit"
          :label="t('auth.acceptInvite.submit')"
          trailing-icon="i-lucide-arrow-right"
          size="lg"
          block
          :loading="pending"
          :disabled="mismatch"
        />
      </UForm>
    </div>
  </div>
</template>
