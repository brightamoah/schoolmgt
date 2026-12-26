<script lang="ts" setup>
import type { AppLocale } from "@athena/contracts";
import type { RadioGroupItem } from "@nuxt/ui";
import type { RadiusPreset } from "~/composables/useSchoolTheme";
import { neutralSwatch, primarySwatch, RADIUS_OPTIONS } from "~/composables/useSchoolTheme";

type ColorPreference = "light" | "dark" | "system";

const { t, locale, locales, setLocale } = useI18n();
const localePath = useLocalePath();
const colorMode = useColorMode();
const { show } = useServerToast();
const { isAdmin } = usePortalNavigation();
const { primaryColor, neutralColor, name: tenantName } = useTenant();
const { radius } = useSchoolTheme();

const languageItems = computed<RadioGroupItem[]>(() =>
  locales.value.map(item => ({
    label: item.name ?? item.code,
    value: item.code,
  })),
);

const appearanceItems = computed<RadioGroupItem[]>(() =>
  (["light", "dark", "system"] as const).map(mode => ({
    label: t(`common.colorMode.${mode}`),
    description: t(`settings.preferences.appearance.${mode}`),
    value: mode,
  })),
);

const radiusItems = computed<RadioGroupItem[]>(() =>
  RADIUS_OPTIONS.map(option => ({
    label: t(`settings.preferences.radius.options.${option.value}.label`),
    value: option.value,
  })),
);

const language = computed<string>({
  get: () => locale.value,
  set: (code) => {
    void setLocale(code as AppLocale).then(() => {
      show({
        kind: "success",
        title: t("settings.preferences.languageSaved"),
        description: t("settings.preferences.languageSavedDescription"),
      });
    });
  },
});

const appearance = computed<ColorPreference>({
  get: () => colorMode.preference as ColorPreference,
  set: (mode) => {
    colorMode.preference = mode;
  },
});

const cornerStyle = computed<RadiusPreset>({
  get: () => radius.value,
  set: (value) => {
    radius.value = value;
    show({
      kind: "success",
      title: t("settings.preferences.radius.saved"),
      description: t("settings.preferences.radius.savedDescription"),
    });
  },
});
</script>

<template>
  <div class="space-y-12">
    <section class="space-y-4">
      <UPageCard
        :title="t('settings.preferences.languageTitle')"
        variant="naked"
      />

      <URadioGroup
        v-model="language"
        :items="languageItems"
        variant="card"
        orientation="horizontal"
        indicator="end"
        :ui="{ fieldset: 'grid gap-3 sm:grid-cols-3', item: 'w-full' }"
      />
    </section>

    <section class="space-y-4">
      <UPageCard
        :title="t('settings.preferences.appearanceTitle')"
        variant="naked"
      />

      <URadioGroup
        v-model="appearance"
        :items="appearanceItems"
        variant="card"
        orientation="horizontal"
        indicator="end"
        :ui="{ fieldset: 'grid gap-3 sm:grid-cols-3', item: 'w-full' }"
      />
    </section>

    <section class="space-y-4">
      <UPageCard
        :title="t('settings.preferences.radius.title')"
        variant="naked"
      />

      <URadioGroup
        v-model="cornerStyle"
        :items="radiusItems"
        variant="card"
        orientation="horizontal"
        indicator="end"
        :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4', item: 'w-full' }"
      />
    </section>

    <section class="space-y-4">
      <UPageCard
        :title="t('settings.preferences.schoolTheme.title')"
        variant="naked"
        orientation="horizontal"
      >
        <UButton
          v-if="isAdmin"
          :label="t('settings.preferences.schoolTheme.manage')"
          :to="localePath('/settings/institution')"
          color="neutral"
          variant="outline"
          size="sm"
          trailing-icon="i-lucide-arrow-right"
          class="w-fit lg:ms-auto"
        />
      </UPageCard>

      <UPageCard
        variant="subtle"
        :ui="{ container: 'p-5 sm:p-5' }"
      >
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <p class="text-sm font-medium text-highlighted">
              {{ tenantName || t("app.name") }}
            </p>

            <p class="text-xs text-muted">
              {{ t("settings.preferences.schoolTheme.activeNote") }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div class="inline-flex items-center gap-2 rounded-md border border-default px-3 py-1.5 text-xs">
              <span
                class="size-3 rounded-full ring-1 ring-inset ring-default"
                :style="{ backgroundColor: primarySwatch(primaryColor) }"
                aria-hidden="true"
              />

              <span class="text-muted">{{ t("settings.preferences.schoolTheme.primary") }}:</span>

              <span class="font-medium text-highlighted">{{ t(`settings.theme.colors.${primaryColor}`) }}</span>
            </div>

            <div class="inline-flex items-center gap-2 rounded-md border border-default px-3 py-1.5 text-xs">
              <span
                class="size-3 rounded-full ring-1 ring-inset ring-default"
                :style="{ backgroundColor: neutralSwatch(neutralColor) }"
                aria-hidden="true"
              />

              <span class="text-muted">{{ t("settings.preferences.schoolTheme.neutral") }}:</span>

              <span class="font-medium text-highlighted">{{ t(`settings.theme.neutrals.${neutralColor}`) }}</span>
            </div>
          </div>
        </div>
      </UPageCard>
    </section>
  </div>
</template>
