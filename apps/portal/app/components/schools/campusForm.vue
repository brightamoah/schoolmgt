<script lang="ts" setup>
import type { Campus, CampusStatus, Institution } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { campusStatusSchema } from "@athena/contracts";

const { institution, campus = null } = defineProps<{
  institution: Institution;
  campus?: Campus | null;
}>();

const emit = defineEmits<{
  saved: [campus: Campus];
}>();

const open = defineModel<boolean>("open", { default: false });

/** Reka UI selects cannot hold an empty value; "inherit" means "use the school's time zone". */
const INHERIT = "inherit";

interface CampusState {
  name: string;
  code: string;
  isMain: boolean;
  status: CampusStatus;
  timezone: string;
  phone: string;
  addressLine1: string;
  city: string;
  region: string;
  countryCode: string;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

function defaults(): CampusState {
  return {
    name: campus?.name ?? "",
    code: campus?.code ?? "",
    isMain: campus?.is_main ?? false,
    status: campus?.status ?? "active",
    timezone: campus?.timezone ?? INHERIT,
    phone: campus?.phone ?? "",
    addressLine1: campus?.address_line1 ?? "",
    city: campus?.city ?? "",
    region: campus?.region ?? "",
    countryCode: campus?.country_code ?? institution.country_code ?? "",
  };
}

const state = reactive<CampusState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const statusItems = computed<SelectMenuItem[]>(() =>
  campusStatusSchema.options.map(value => ({
    label: t(`settings.schools.campusStatuses.${value}`),
    value,
  })),
);

const timeZones = computed<SelectMenuItem[]>(() => {
  const zones = typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : [];
  return [
    { label: `${t("settings.schools.form.campusTimezoneHint")}`, value: INHERIT },
    ...zones.map(zone => ({ label: zone, value: zone })),
  ];
});

async function submit() {
  if (campus && !(await confirmSave(campus.name))) return;
  const body = {
    name: state.name,
    code: state.code,
    is_main: state.isMain,
    status: state.status,
    timezone: state.timezone === INHERIT
      ? null
      : state.timezone,
    phone: state.phone,
    address_line1: state.addressLine1,
    city: state.city,
    region: state.region,
    country_code: state.countryCode,
  };
  const base = `/api/admin/institutions/${institution.id}/campuses`;
  const result = await run(() => (campus
    ? $fetch<{ data: Campus }>(`${base}/${campus.id}`, { method: "PUT", body })
    : $fetch<{ data: Campus }>(base, { method: "POST", body })));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="campus ? t('settings.schools.editCampus') : t('settings.schools.addCampus')"
    :description="institution.name"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <UFormField
            :label="t('settings.schools.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.campusName')"
              :minlength="2"
              :maxlength="160"
              required
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('settings.schools.form.code')"
            name="code"
            required
          >
            <UInput
              v-model="state.code"
              :placeholder="t('placeholders.campusCode')"
              :maxlength="24"
              required
              class="w-full uppercase"
            />
          </UFormField>
        </div>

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

        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            :label="t('settings.schools.form.city')"
            name="city"
          >
            <UInput
              v-model="state.city"
              :placeholder="t('placeholders.city')"
              :maxlength="80"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('settings.schools.form.region')"
            name="region"
          >
            <UInput
              v-model="state.region"
              :placeholder="t('placeholders.region')"
              :maxlength="80"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('settings.schools.form.country')"
            name="countryCode"
          >
            <UInput
              v-model="state.countryCode"
              :placeholder="t('placeholders.country')"
              :maxlength="2"
              class="w-full uppercase"
            />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('settings.schools.form.phone')"
            name="phone"
          >
            <UInput
              v-model="state.phone"
              :placeholder="t('placeholders.officePhone')"
              type="tel"
              :maxlength="40"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('settings.schools.form.campusTimezone')"
            name="timezone"
            required
          >
            <USelectMenu
              v-model="state.timezone"
              :items="timeZones"
              value-key="value"
              virtualize
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="campus"
            :label="t('settings.schools.form.status')"
            name="status"
            required
          >
            <USelectMenu
              v-model="state.status"
              :items="statusItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>
        </div>

        <USwitch
          v-model="state.isMain"
          :label="t('settings.schools.form.isMain')"
          :description="t('settings.schools.form.isMainHint')"
        />

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="campus ? t('common.save') : t('common.add')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
