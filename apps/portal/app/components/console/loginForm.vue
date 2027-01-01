<script lang="ts" setup>
import type { OperatorChallenge, OperatorSignedInResponse } from "@athena/contracts";
import { renderSVG } from "uqr";

/** Password, then a code. The first time, the authenticator app is set up in between. */
const { t } = useI18n();
const localePath = useLocalePath();

const state = reactive<{ email: string; password: string }>({ email: "", password: "" });
const challenge = ref<OperatorChallenge | null>(null);
const digits = ref<number[]>([]);
const recoveryCodes = ref<string[]>([]);
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

const setup = computed(() => challenge.value?.setup ?? null);
const qr = computed<string>(() => setup.value
  ? `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(setup.value.uri, { border: 2 }))}`
  : "");
const groupedSecret = computed<string>(() => setup.value?.secret.replace(/(.{4})(?=.)/g, "$1 ") ?? "");

function startAgain(message = "") {
  challenge.value = null;
  digits.value = [];
  state.password = "";
  errorMessage.value = message;
}

async function finish() {
  // A full page load, so nothing of the sign-in stays in memory.
  await navigateTo(localePath("/console/requests"), { external: true, replace: true });
}

async function signIn() {
  pending.value = true;
  errorMessage.value = "";
  try {
    const { data } = await $fetch<{ data: OperatorChallenge }>("/api/platform/auth/login", {
      method: "POST",
      body: { ...state },
    });
    challenge.value = data;
    state.password = "";
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.login.genericError"));
  }
  finally {
    pending.value = false;
  }
}

async function confirmApp() {
  if (pending.value || digits.value.join("").length < 6) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    const { data } = await $fetch<OperatorSignedInResponse>("/api/platform/auth/verify", {
      method: "POST",
      body: {
        challenge: challenge.value?.challenge,
        code: digits.value.join(""),
      },
    });
    if (!data.recovery_codes) {
      // Keeps loading until the console has replaced this page.
      await finish();
      return;
    }
    recoveryCodes.value = data.recovery_codes;
    pending.value = false;
  }
  catch (error) {
    const message = messageFromError(error, t("auth.twoFactor.error"));
    if ((error as { status?: number }).status === 401) startAgain(message);
    else errorMessage.value = message;
    digits.value = [];
    pending.value = false;
  }
}
</script>

<template>
  <div
    v-auto-animate
    class="space-y-5"
  >
    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage"
    />

    <AccountRecoveryCodes
      v-if="recoveryCodes.length > 0"
      :codes="recoveryCodes"
      @done="finish"
    />

    <UForm
      v-else-if="challenge && setup"
      :state="{ digits }"
      class="space-y-5"
      @submit="confirmApp"
    >
      <div class="space-y-1">
        <h2 class="text-base font-semibold text-highlighted">
          {{ t("console.login.setupTitle") }}
        </h2>

        <p class="text-sm text-muted">
          {{ t("account.twoFactor.scan") }}
        </p>
      </div>

      <!-- Scanners need dark on light, so the picture keeps its own white background. -->
      <img
        :src="qr"
        :alt="t('account.twoFactor.qrAlt')"
        class="mx-auto size-48 rounded-lg"
      >

      <p class="text-sm text-muted">
        {{ t("account.twoFactor.manual") }}
        <span class="mt-1 block font-mono text-highlighted select-all">{{ groupedSecret }}</span>
      </p>

      <UFormField
        :label="t('auth.twoFactor.code')"
        required
      >
        <UPinInput
          v-model="digits"
          :length="6"
          type="number"
          otp
          size="xl"
          @complete="confirmApp"
        />
      </UFormField>

      <UButton
        type="submit"
        :label="t('auth.twoFactor.submit')"
        :loading="pending"
        :disabled="digits.length < 6"
        size="lg"
        block
      />
    </UForm>

    <AuthSecondStep
      v-else-if="challenge"
      :challenge="challenge.challenge"
      url="/api/platform/auth/verify"
      @done="finish"
      @expired="startAgain"
      @back="startAgain()"
    />

    <UForm
      v-else
      :state="state"
      class="space-y-5"
      @submit="signIn"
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
          :placeholder="t('placeholders.email')"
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
          :placeholder="t('placeholders.password')"
          autocomplete="current-password"
          size="lg"
        />
      </UFormField>

      <UButton
        type="submit"
        :label="t('console.login.continue')"
        :loading="pending"
        :disabled="!state.email || !state.password"
        size="lg"
        block
      />

      <UButton
        :label="t('console.login.forgot')"
        :to="localePath('/console/forgot-password')"
        variant="link"
        size="sm"
        class="px-0"
      />
    </UForm>
  </div>
</template>
