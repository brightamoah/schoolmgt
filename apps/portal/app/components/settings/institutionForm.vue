<script lang="ts" setup>
import type { AppLocale, TenantSettings, ThemeNeutralColor, ThemePrimaryColor, TwoFactorPolicy } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { twoFactorPolicySchema } from "@athena/contracts";

const { settings } = defineProps<{
  settings: TenantSettings;
}>();

const emit = defineEmits<{
  saved: [];
}>();

interface InstitutionState {
  name: string;
  defaultLocale: AppLocale;
  timezone: string;
  selfSignupEnabled: boolean;
  twoFactorPolicy: TwoFactorPolicy;
  primaryColor: ThemePrimaryColor;
  neutralColor: ThemeNeutralColor;
}

const { t, locales, locale } = useI18n();
const confirmSave = useConfirmSave();
const { showResult } = useServerToast();
const { applyColors, syncTenantTheme } = useSchoolTheme();

function fromSettings(value: TenantSettings): InstitutionState {
  return {
    name: value.name,
    defaultLocale: value.default_locale,
    timezone: value.timezone,
    selfSignupEnabled: value.self_signup_enabled,
    twoFactorPolicy: value.two_factor_policy,
    primaryColor: value.primary_color,
    neutralColor: value.neutral_color,
  };
}

const state = reactive<InstitutionState>(fromSettings(settings));
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(() => settings, (value) => {
  Object.assign(state, fromSettings(value));
  applyColors(value.primary_color, value.neutral_color);
});

const changed = computed<boolean>(() => {
  const saved = fromSettings(settings);
  return state.name.trim() !== saved.name
    || state.defaultLocale !== saved.defaultLocale
    || state.timezone !== saved.timezone
    || state.selfSignupEnabled !== saved.selfSignupEnabled
    || state.twoFactorPolicy !== saved.twoFactorPolicy
    || state.primaryColor !== saved.primaryColor
    || state.neutralColor !== saved.neutralColor;
});

const themeChanged = computed<boolean>(() =>
  state.primaryColor !== settings.primary_color
  || state.neutralColor !== settings.neutral_color);

function resetTheme() {
  state.primaryColor = settings.primary_color;
  state.neutralColor = settings.neutral_color;
  applyColors(settings.primary_color, settings.neutral_color);
}

onBeforeUnmount(() => {
  // Restore saved tenant colors if the admin navigated away without saving.
  if (themeChanged.value) {
    applyColors(settings.primary_color, settings.neutral_color);
  }
});

const localeItems = computed<SelectMenuItem[]>(() =>
  locales.value.map(item => ({ label: item.name ?? item.code, value: item.code })),
);

const policyItems = computed<SelectMenuItem[]>(() =>
  twoFactorPolicySchema.options.map(value => ({
    label: t(`settings.institution.twoFactorPolicies.${value}`),
    value,
  })),
);

const timeZones = computed<string[]>(() => {
  const zones = typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : [];
  return Array.from(new Set(["UTC", ...zones, state.timezone]));
});

const facts = computed(() => [
  {
    key: "slug",
    label: t("settings.institution.slug"),
    value: settings.slug,
  },
  {
    key: "status",
    label: t("settings.institution.status"),
    value: t(`settings.institution.statuses.${settings.status}`),
  },
  {
    key: "created",
    label: t("settings.institution.created"),
    value: formatDate(settings.created_at, locale.value),
  },
]);

async function submit() {
  if (!(await confirmSave())) return;
  errorMessage.value = "";
  pending.value = true;

  try {
    const result = await $fetch("/api/admin/institution", {
      method: "PUT",
      body: {
        name: state.name.trim(),
        default_locale: state.defaultLocale,
        timezone: state.timezone,
        self_signup_enabled: state.selfSignupEnabled,
        two_factor_policy: state.twoFactorPolicy,
        primary_color: state.primaryColor,
        neutral_color: state.neutralColor,
      },
    });
    syncTenantTheme(state.primaryColor, state.neutralColor);
    await refreshNuxtData("tenant-context");
    emit("saved");
    showResult(result);
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("settings.institution.saveError"));
  }
  finally {
    pending.value = false;
  }
}

useUnsavedChanges(() => changed.value);
</script>

<template>
  <div class="space-y-12">
    <UForm
      :state="state"
      class="space-y-4"
      @submit="submit"
    >
      <UPageCard
        :title="t('settings.institution.title')"
        variant="naked"
        orientation="horizontal"
      >
        <UButton
          type="submit"
          :label="t('common.save')"
          :loading="pending"
          :disabled="!changed"
          class="w-fit lg:ms-auto"
        />
      </UPageCard>

      <div v-auto-animate>
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />
      </div>

      <UPageCard
        variant="subtle"
        :ui="{ container: 'divide-y divide-default gap-0 p-0 sm:p-0' }"
      >
        <UFormField
          :label="t('settings.institution.logo')"
          :description="t('settings.institution.logoHint')"
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-md' }"
        >
          <SettingsLogoUpload />
        </UFormField>

        <UFormField
          :label="t('settings.institution.name')"
          :description="t('settings.institution.nameHint')"
          name="name"
          required
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <UInput
            v-model="state.name"
            :placeholder="t('placeholders.schoolName')"
            :minlength="2"
            :maxlength="120"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('settings.institution.defaultLocale')"
          :description="t('settings.institution.defaultLocaleHint')"
          name="defaultLocale"
          required
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <USelectMenu
            v-model="state.defaultLocale"
            :items="localeItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('settings.institution.timezone')"
          :description="t('settings.institution.timezoneHint')"
          name="timezone"
          required
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <USelectMenu
            v-model="state.timezone"
            :items="timeZones"
            :search-input="{ placeholder: t('settings.institution.timezoneSearch') }"
            virtualize
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('settings.institution.selfSignup')"
          :description="t('settings.institution.selfSignupHint')"
          name="selfSignupEnabled"
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'sm:pt-1' }"
        >
          <USwitch v-model="state.selfSignupEnabled" />
        </UFormField>

        <UFormField
          :label="t('settings.institution.twoFactorPolicy')"
          :description="t('settings.institution.twoFactorPolicyHint')"
          name="twoFactorPolicy"
          required
          class="flex items-start justify-between gap-4 p-5 max-sm:flex-col"
          :ui="{ container: 'w-full sm:max-w-xs' }"
        >
          <USelectMenu
            v-model="state.twoFactorPolicy"
            :items="policyItems"
            value-key="value"
            :search-input="false"
            class="w-full"
          />
        </UFormField>
      </UPageCard>

      <div class="space-y-4 pt-8">
        <UPageCard
          :title="t('settings.theme.title')"
          variant="naked"
          orientation="horizontal"
        >
          <div class="flex flex-wrap items-center gap-2 lg:ms-auto">
            <UButton
              v-if="themeChanged"
              :label="t('settings.theme.reset')"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="resetTheme"
            />

            <UButton
              type="submit"
              :label="t('common.save')"
              :loading="pending"
              :disabled="!changed"
              size="sm"
            />
          </div>
        </UPageCard>

        <UPageCard
          variant="subtle"
          :ui="{ container: 'p-0 sm:p-0' }"
        >
          <SettingsThemePicker
            v-model:primary="state.primaryColor"
            v-model:neutral="state.neutralColor"
          />
        </UPageCard>
      </div>
    </UForm>

    <section class="space-y-4">
      <UPageCard
        :title="t('settings.institution.domainsTitle')"
        :description="t('settings.institution.domainsDescription')"
        variant="naked"
      />

      <ul class="divide-y divide-default surface">
        <li
          v-for="domain in settings.domains"
          :key="domain.host"
          class="flex flex-wrap items-center gap-3 p-5"
        >
          <UIcon
            name="i-lucide-globe"
            class="size-5 shrink-0 text-primary"
          />

          <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ domain.host }}</span>

          <UBadge
            v-if="domain.is_primary"
            :label="t('settings.institution.primary')"
            color="primary"
            variant="subtle"
            size="sm"
          />

          <UBadge
            :label="domain.verified ? t('settings.institution.verified') : t('settings.institution.pending')"
            :color="domain.verified ? 'success' : 'warning'"
            variant="subtle"
            size="sm"
          />
        </li>

        <li
          v-if="settings.domains.length === 0"
          class="p-5 text-sm text-muted"
        >
          {{ t("settings.institution.noDomains") }}
        </li>
      </ul>

      <p class="text-sm text-muted">
        {{ t("settings.institution.domainsNote") }}
      </p>
    </section>

    <section class="space-y-4">
      <UPageCard
        :title="t('settings.institution.detailsTitle')"
        variant="naked"
      />

      <dl class="grid divide-y divide-default surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div
          v-for="fact in facts"
          :key="fact.key"
          class="space-y-1 p-5"
        >
          <dt class="text-sm text-muted">
            {{ fact.label }}
          </dt>

          <dd class="font-medium text-highlighted">
            {{ fact.value }}
          </dd>
        </div>
      </dl>
    </section>
  </div>
</template>
