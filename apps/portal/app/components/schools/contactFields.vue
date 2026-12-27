<script lang="ts" setup>
import type { SchoolState } from "~/composables/useSchoolForm";

const state = defineModel<SchoolState>("state", { required: true });

const { t } = useI18n();
const { timeZones, localeItems } = useSchoolForm();

const zoneItems = computed<string[]>(() => timeZones(state.value.timezone));

const contact = computed(() => [
  {
    name: "email",
    label: t("settings.schools.form.email"),
    placeholder: t("placeholders.replyTo"),
    type: "email",
    max: 254,
  },
  {
    name: "phone",
    label: t("settings.schools.form.phone"),
    placeholder: t("placeholders.officePhone"),
    type: "tel",
    max: 40,
  },
] as const);

const address = computed(() => [
  {
    name: "city",
    label: t("settings.schools.form.city"),
    placeholder: t("placeholders.city"),
    max: 80,
  },
  {
    name: "district",
    label: t("settings.schools.form.district"),
    placeholder: t("placeholders.district"),
    max: 80,
  },
  {
    name: "region",
    label: t("settings.schools.form.region"),
    placeholder: t("placeholders.region"),
    max: 80,
  },
  {
    name: "postalCode",
    label: t("settings.schools.form.postalCode"),
    placeholder: t("placeholders.postalCode"),
    max: 20,
  },
] as const);
</script>

<template>
  <div class="space-y-8">
    <fieldset class="space-y-4">
      <legend class="mb-3 text-base font-semibold text-highlighted">
        {{ t("settings.schools.sections.calendar") }}
      </legend>

      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField
          :label="t('settings.schools.form.timezone')"
          name="timezone"
          required
        >
          <USelectMenu
            v-model="state.timezone"
            :placeholder="t('placeholders.choose')"
            :items="zoneItems"
            virtualize
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('settings.schools.form.currency')"
          name="currency"
          required
        >
          <FormCurrencySelect v-model="state.currency" />
        </UFormField>

        <UFormField
          :label="t('settings.schools.form.locale')"
          name="locale"
          required
        >
          <USelectMenu
            v-model="state.locale"
            :items="localeItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>
      </div>
    </fieldset>

    <fieldset class="space-y-4">
      <legend class="mb-3 text-base font-semibold text-highlighted">
        {{ t("settings.schools.sections.contact") }}
      </legend>

      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          v-for="field in contact"
          :key="field.name"
          :label="field.label"
          :name="field.name"
        >
          <UInput
            v-model="state[field.name]"
            :placeholder="field.placeholder"
            :type="field.type"
            :maxlength="field.max"
            class="w-full"
          />
        </UFormField>
      </div>

      <UFormField
        :label="t('settings.schools.form.website')"
        name="website"
      >
        <UInput
          v-model="state.website"
          type="url"
          placeholder="https://"
          class="w-full"
        />
      </UFormField>
    </fieldset>

    <fieldset class="space-y-4">
      <legend class="mb-3 text-base font-semibold text-highlighted">
        {{ t("settings.schools.sections.address") }}
      </legend>

      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          :label="t('settings.schools.form.country')"
          :description="t('settings.schools.form.countryHint')"
          name="countryCode"
          class="sm:col-span-2"
        >
          <FormCountrySelect v-model="state.countryCode" />
        </UFormField>

        <UFormField
          :label="t('settings.schools.form.addressLine1')"
          name="addressLine1"
        >
          <UInput
            v-model="state.addressLine1"
            :placeholder="t('placeholders.address')"
            :maxlength="160"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('settings.schools.form.addressLine2')"
          name="addressLine2"
        >
          <UInput
            v-model="state.addressLine2"
            :placeholder="t('placeholders.addressLine2')"
            :maxlength="160"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-for="field in address"
          :key="field.name"
          :label="field.label"
          :name="field.name"
        >
          <FormSuggestInput
            v-model="state[field.name]"
            :suggestions="field.name === 'region' ? regionsOf(state.countryCode) : []"
            :placeholder="field.placeholder"
            :maxlength="field.max"
          />
        </UFormField>
      </div>
    </fieldset>
  </div>
</template>
