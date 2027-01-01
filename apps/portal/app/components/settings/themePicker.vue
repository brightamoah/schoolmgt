<script lang="ts" setup>
import type { ThemeNeutralColor, ThemePrimaryColor } from "@athena/contracts";
import { nearestThemeColor } from "@athena/contracts";
import { SCHOOL_NEUTRAL_COLORS, SCHOOL_PRIMARY_COLORS } from "~/composables/useSchoolTheme";

const primary = defineModel<ThemePrimaryColor>("primary", { required: true });
const neutral = defineModel<ThemeNeutralColor>("neutral", { required: true });

const { t } = useI18n();
const { applyColors } = useSchoolTheme();

function selectPrimary(color: ThemePrimaryColor) {
  primary.value = color;
  applyColors(color, neutral.value);
}

/** The school's own colour, matched to the closest Nuxt UI palette (by hue). */
const schoolColour = ref<string>("");
const matched = computed<ThemePrimaryColor | null>(() =>
  schoolColour.value
    ? nearestThemeColor(schoolColour.value)
    : null);
const noHue = computed<boolean>(() => /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(schoolColour.value) && !matched.value);

watch(matched, (color) => {
  if (color && color !== primary.value) selectPrimary(color);
});

function selectNeutral(color: ThemeNeutralColor) {
  neutral.value = color;
  applyColors(primary.value, color);
}
</script>

<template>
  <div class="divide-y divide-default">
    <div class="space-y-3 p-5">
      <p class="text-sm font-medium text-highlighted">
        {{ t("settings.theme.primaryTitle") }}
      </p>

      <div class="flex flex-wrap items-end gap-3">
        <UFormField
          :label="t('settings.theme.schoolColour')"
          :description="t('settings.theme.schoolColourHint')"
          class="w-full sm:w-72"
        >
          <UInput
            v-model.trim="schoolColour"
            placeholder="#002147"
            maxlength="7"
            class="w-full"
          >
            <template #leading>
              <UPopover>
                <UButton
                  color="neutral"
                  variant="link"
                  size="xs"
                  :aria-label="t('settings.theme.openColourPicker')"
                  class="p-0"
                >
                  <span
                    class="size-4 rounded-full ring-1 ring-inset ring-default"
                    :style="{ backgroundColor: schoolColour || 'transparent' }"
                    aria-hidden="true"
                  />
                </UButton>

                <template #content>
                  <UColorPicker
                    v-model="schoolColour"
                    class="p-2"
                  />
                </template>
              </UPopover>
            </template>
          </UInput>
        </UFormField>

        <p
          v-if="matched"
          class="flex items-center gap-1.5 pb-2 text-sm text-muted"
        >
          <UIcon
            name="i-lucide-wand-sparkles"
            class="size-4 text-primary"
          />
          {{ t("settings.theme.matched", { color: t(`settings.theme.colors.${matched}`) }) }}
        </p>

        <p
          v-else-if="noHue"
          class="pb-2 text-sm text-warning"
        >
          {{ t("settings.theme.noHue") }}
        </p>
      </div>

      <div
        role="radiogroup"
        :aria-label="t('settings.theme.primaryTitle')"
        class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6"
      >
        <UButton
          v-for="item in SCHOOL_PRIMARY_COLORS"
          :key="item.value"
          color="neutral"
          :variant="primary === item.value ? 'soft' : 'outline'"
          size="sm"
          role="radio"
          :aria-checked="primary === item.value"
          class="justify-start gap-2"
          :class="primary === item.value ? 'ring-2 ring-primary' : ''"
          @click="selectPrimary(item.value)"
        >
          <span
            class="size-3.5 shrink-0 rounded-full ring-1 ring-inset ring-default"
            :style="{ backgroundColor: item.swatch }"
            aria-hidden="true"
          />

          <span class="truncate text-xs">
            {{ t(`settings.theme.colors.${item.value}`) }}
          </span>

          <UIcon
            v-if="primary === item.value"
            name="i-lucide-check"
            class="ms-auto size-3.5 shrink-0 text-primary"
          />
        </UButton>
      </div>
    </div>

    <div class="space-y-3 p-5">
      <p class="text-sm font-medium text-highlighted">
        {{ t("settings.theme.neutralTitle") }}
      </p>

      <div
        role="radiogroup"
        :aria-label="t('settings.theme.neutralTitle')"
        class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5"
      >
        <UButton
          v-for="item in SCHOOL_NEUTRAL_COLORS"
          :key="item.value"
          color="neutral"
          :variant="neutral === item.value ? 'soft' : 'outline'"
          size="sm"
          role="radio"
          :aria-checked="neutral === item.value"
          class="justify-start gap-2"
          :class="neutral === item.value ? 'ring-2 ring-primary' : ''"
          @click="selectNeutral(item.value)"
        >
          <span
            class="size-3.5 shrink-0 rounded-full ring-1 ring-inset ring-default"
            :style="{ backgroundColor: item.swatch }"
            aria-hidden="true"
          />

          <span class="truncate text-xs">
            {{ t(`settings.theme.neutrals.${item.value}`) }}
          </span>

          <UIcon
            v-if="neutral === item.value"
            name="i-lucide-check"
            class="ms-auto size-3.5 shrink-0 text-primary"
          />
        </UButton>
      </div>
    </div>

    <div class="space-y-3 bg-muted/30 p-5">
      <p class="text-muted type-eyebrow">
        {{ t("settings.theme.previewTitle") }}
      </p>

      <div class="flex flex-wrap items-center gap-3">
        <UButton
          :label="t('settings.theme.previewPrimaryButton')"
          icon="i-lucide-check"
          size="sm"
        />

        <UButton
          :label="t('settings.theme.previewSoftButton')"
          variant="soft"
          size="sm"
        />

        <UBadge
          :label="t('settings.theme.previewBadge')"
          color="primary"
          variant="subtle"
          size="md"
        />

        <div class="min-w-36 flex-1">
          <UProgress
            :model-value="78"
            :max="100"
            color="primary"
            size="sm"
          />
        </div>
      </div>
    </div>
  </div>
</template>
