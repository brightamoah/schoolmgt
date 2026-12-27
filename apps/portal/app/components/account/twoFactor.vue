<script lang="ts" setup>
import type { RecoveryCodesResponse, TwoFactorSetup, TwoFactorStatus } from "@athena/contracts";
import { renderSVG } from "uqr";

const { t } = useI18n();
const { showResult } = useServerToast();
const { user, fetch: refreshSession } = useUserSession();

type Mode = "setup" | "codes" | "disable";
type Step = "password" | "scan" | "secure" | "recovery";

const { data, status, error, refresh } = useFetch<{ data: TwoFactorStatus }>("/api/account/two-factor", {
  method: "GET",
  key: "account-two-factor",
  lazy: true,
});
const state = computed<TwoFactorStatus | null>(() => data.value?.data ?? null);

const open = ref<boolean>(false);
const mode = ref<Mode>("setup");
const step = ref<Step>("password");
const password = ref<string>("");
const code = ref<string>("");
const setup = ref<TwoFactorSetup | null>(null);
const codes = ref<string[]>([]);
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

/** Drawn in the browser, so the secret never reaches an image service. */
const qr = computed<string>(() => (setup.value
  ? `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(setup.value.uri, { border: 2 }))}`
  : ""));
const groupedSecret = computed<string>(() => setup.value?.secret.match(/.{1,4}/g)?.join(" ") ?? "");

function start(next: Mode) {
  mode.value = next;
  step.value = next === "setup"
    ? "password"
    : "secure";
  password.value = "";
  code.value = "";
  setup.value = null;
  codes.value = [];
  errorMessage.value = "";
  open.value = true;
}
function close() {
  open.value = false;
}
// Nothing secret stays in memory once the window is closed.
watch(open, (value) => {
  if (value) return;
  password.value = "";
  code.value = "";
  setup.value = null;
  codes.value = [];
});

async function attempt(action: () => Promise<void>) {
  pending.value = true;
  errorMessage.value = "";
  try {
    await action();
  }
  catch (failure) {
    errorMessage.value = messageFromError(failure, t("account.twoFactor.error"));
    code.value = "";
  }
  finally {
    pending.value = false;
  }
}

function submit() {
  return attempt(async () => {
    if (step.value === "password") {
      const result = await $fetch<{ data: TwoFactorSetup }>("/api/account/two-factor/start", {
        method: "POST",
        body: { current_password: password.value },
      });
      setup.value = result.data;
      step.value = "scan";
      return;
    }
    if (mode.value === "disable") {
      const result = await $fetch("/api/account/two-factor/disable", {
        method: "POST",
        body: { current_password: password.value, code: code.value },
      });
      close();
      showResult(result);
      await refresh();
      return;
    }
    const result = step.value === "scan"
      ? await $fetch<RecoveryCodesResponse>("/api/account/two-factor/confirm", {
          method: "POST",
          body: { code: code.value },
        })
      : await $fetch<RecoveryCodesResponse>("/api/account/two-factor/recovery-codes", {
          method: "POST",
          body: { current_password: password.value, code: code.value },
        });
    codes.value = result.data.recovery_codes;
    step.value = "recovery";
    await Promise.all([
      refresh(),
      refreshSession(),
    ]);
  });
}

const ready = computed<boolean>(() => {
  if (step.value === "password") return password.value !== "";
  if (step.value === "scan") return /^\d{6}$/.test(code.value.trim());
  return password.value !== "" && code.value.trim().length >= 6;
});
</script>

<template>
  <section class="space-y-4">
    <UAlert
      v-if="user?.twoFactorSetup"
      color="warning"
      variant="subtle"
      icon="i-lucide-shield-alert"
      :title="t('account.twoFactor.requiredTitle')"
      :description="t('account.twoFactor.requiredDescription')"
    />

    <UPageCard
      :title="t('account.twoFactor.title')"
      :description="t('account.twoFactor.description')"
      variant="naked"
      orientation="horizontal"
    >
      <UButton
        v-if="state && !state.enabled"
        :label="t('account.twoFactor.turnOn')"
        icon="i-lucide-shield-check"
        :disabled="!state.available"
        class="w-fit lg:ms-auto"
        @click="start('setup')"
      />
    </UPageCard>

    <SettingsSkeleton
      v-if="status === 'pending' && !data"
      :rows="1"
    />

    <AppLoadError
      v-else-if="error"
      :title="t('account.twoFactor.error')"
      :error="error"
      @retry="refresh()"
    />

    <UPageCard
      v-else-if="state"
      variant="subtle"
      :ui="{ container: 'gap-y-4 p-5 sm:p-6' }"
    >
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <UIcon
            :name="state.enabled ? 'i-lucide-shield-check' : 'i-lucide-shield-off'"
            class="size-5 shrink-0"
            :class="state.enabled ? 'text-success' : 'text-dimmed'"
          />

          <div>
            <p class="font-medium text-highlighted">
              {{ state.enabled ? t("account.twoFactor.on") : t("account.twoFactor.off") }}
            </p>

            <p
              class="text-sm"
              :class="state.enabled && state.recovery_codes_left < 3 ? 'text-warning' : 'text-muted'"
            >
              <template v-if="state.enabled">
                {{ t("account.twoFactor.codesLeft", { count: state.recovery_codes_left }, state.recovery_codes_left) }}
              </template>

              <template v-else>
                {{ state.available ? t("account.twoFactor.offHint") : t("account.twoFactor.unavailable") }}
              </template>
            </p>
          </div>
        </div>

        <div
          v-if="state.enabled"
          class="flex flex-wrap gap-2"
        >
          <UButton
            :label="t('account.twoFactor.newCodes')"
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            @click="start('codes')"
          />

          <UButton
            :label="t('account.twoFactor.turnOff')"
            color="error"
            variant="ghost"
            @click="start('disable')"
          />
        </div>
      </div>
    </UPageCard>

    <UModal
      v-model:open="open"
      :title="t(`account.twoFactor.modes.${mode}`)"
      :dismissible="step !== 'recovery'"
      :close="step !== 'recovery'"
    >
      <template #body>
        <AccountRecoveryCodes
          v-if="step === 'recovery'"
          :codes="codes"
          @done="close"
        />

        <UForm
          v-else
          :state="{ password, code }"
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
            v-if="step !== 'scan'"
            :label="t('common.currentPassword')"
            required
          >
            <FormPasswordInput
              v-model="password"
              :placeholder="t('placeholders.currentPassword')"
              autocomplete="current-password"
            />
          </UFormField>

          <template v-if="step === 'scan'">
            <p class="text-sm text-muted">
              {{ t("account.twoFactor.scan") }}
            </p>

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
          </template>

          <UFormField
            v-if="step !== 'password'"
            :label="t('auth.twoFactor.code')"
            :help="step === 'secure' ? t('auth.twoFactor.codeHelp') : undefined"
            required
          >
            <UInput
              v-model="code"
              :placeholder="t('placeholders.authCode')"
              :inputmode="step === 'scan' ? 'numeric' : 'text'"
              autocomplete="one-time-code"
              :maxlength="16"
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="close"
            />

            <UButton
              type="submit"
              :label="mode === 'disable' ? t('account.twoFactor.turnOff') : t('account.twoFactor.continue')"
              :color="mode === 'disable' ? 'error' : 'primary'"
              :loading="pending"
              :disabled="!ready"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </section>
</template>
