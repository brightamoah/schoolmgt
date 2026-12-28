<script lang="ts" setup>
import type { AppLocale } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { isReservedSchoolSlug, schoolHost, schoolSlugSchema, suggestSchoolSlug } from "@athena/contracts";

/** What a new school is called, for creating one and for asking for one. */
const { hostSuffix = null } = defineProps<{
  /** Shows the full address; the public form does not know it. */
  hostSuffix?: string | null;
}>();
const name = defineModel<string>("name", { required: true });
const slug = defineModel<string>("slug", { required: true });
const timezone = defineModel<string>("timezone", { required: true });
const defaultLocale = defineModel<AppLocale>("locale", { required: true });

const { t, locales } = useI18n();

/** The short name follows the school's name until somebody writes their own. */
const slugEdited = ref<boolean>(Boolean(slug.value) && slug.value !== suggestSchoolSlug(name.value));
watch(name, (value) => {
  if (!slugEdited.value) slug.value = suggestSchoolSlug(value);
});

const typedSlug = computed<string>(() => slug.value.trim().toLowerCase());
const slugError = computed<string | undefined>(() => {
  if (!typedSlug.value || schoolSlugSchema.safeParse(typedSlug.value).success) return undefined;
  return isReservedSchoolSlug(typedSlug.value)
    ? t("platform.schools.form.slugReserved")
    : t("platform.schools.form.slugInvalid");
});
const slugHelp = computed<string>(() => typedSlug.value && !slugError.value && hostSuffix
  ? t("platform.schools.form.address", {
      host: schoolHost(typedSlug.value, hostSuffix),
    })
  : t("platform.schools.form.slugHelp"));

const localeItems = computed<SelectMenuItem[]>(() => locales.value.map(item => ({
  label: item.name ?? item.code,
  value: item.code as AppLocale,
})));
const timeZones = computed<string[]>(() => Array.from(new Set([
  "Africa/Accra",
  "UTC",
  ...(typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : []),
])));
</script>

<template>
  <div class="space-y-5">
    <UFormField
      :label="t('platform.schools.form.name')"
      name="name"
      required
    >
      <UInput
        v-model="name"
        :placeholder="t('placeholders.schoolName')"
        autocomplete="off"
        :minlength="2"
        :maxlength="120"
        required
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="t('platform.schools.form.slug')"
      name="slug"
      :error="slugError"
      :help="slugHelp"
      required
    >
      <UInput
        v-model="slug"
        :placeholder="t('placeholders.schoolSlug')"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        :maxlength="40"
        required
        class="w-full"
        @input="slugEdited = true"
      />
    </UFormField>

    <div class="grid gap-5 sm:grid-cols-2">
      <UFormField
        :label="t('platform.schools.form.timezone')"
        name="timezone"
        required
      >
        <USelectMenu
          v-model="timezone"
          :items="timeZones"
          :search-input="{ placeholder: t('settings.institution.timezoneSearch') }"
          virtualize
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('common.language')"
        name="default_locale"
        required
      >
        <USelectMenu
          v-model="defaultLocale"
          :items="localeItems"
          value-key="value"
          class="w-full"
        />
      </UFormField>
    </div>
  </div>
</template>
