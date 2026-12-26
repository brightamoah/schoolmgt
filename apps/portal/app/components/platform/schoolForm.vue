<script lang="ts" setup>
import type { AppLocale, CreateSchoolRequest, PlatformSchoolDetails } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { createSchoolRequestSchema, isReservedSchoolSlug, schoolHost, schoolSlugSchema, suggestSchoolSlug } from "@athena/contracts";

const { hostSuffix } = defineProps<{ hostSuffix: string }>();
const emit = defineEmits<{ created: [school: PlatformSchoolDetails] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locales } = useI18n();
const { run, pending } = useApiAction();

function emptyState(): CreateSchoolRequest {
  return {
    name: "",
    slug: "",
    timezone: "Africa/Accra",
    default_locale: "en",
    admin_name: "",
    admin_email: "",
  };
}
const state = reactive<CreateSchoolRequest>(emptyState());
/** The short name follows the school's name until somebody writes their own. */
const slugEdited = ref<boolean>(false);

watch(open, (value) => {
  if (!value) return;
  Object.assign(state, emptyState());
  slugEdited.value = false;
});
watch(() => state.name, (name) => {
  if (!slugEdited.value) state.slug = suggestSchoolSlug(name);
});

const slug = computed<string>(() => state.slug.trim().toLowerCase());
const slugError = computed<string | undefined>(() => {
  if (!slug.value || schoolSlugSchema.safeParse(slug.value).success) return undefined;
  return isReservedSchoolSlug(slug.value)
    ? t("platform.schools.form.slugReserved")
    : t("platform.schools.form.slugInvalid");
});
const ready = computed<boolean>(() => createSchoolRequestSchema.safeParse(state).success);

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

async function submit() {
  if (!ready.value) return;
  const result = await run(() => $fetch<{ data: PlatformSchoolDetails }>("/api/platform/schools", {
    method: "POST",
    body: { ...state, slug: slug.value },
  }));
  if (result) {
    emit("created", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('platform.schools.form.title')"
    :description="t('platform.schools.form.description')"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-8"
        @submit="submit"
      >
        <section class="space-y-5">
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("platform.schools.form.school") }}
          </h3>

          <UFormField
            :label="t('platform.schools.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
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
            :help="slug && !slugError ? t('platform.schools.form.address', { host: schoolHost(slug, hostSuffix) }) : t('platform.schools.form.slugHelp')"
            required
          >
            <UInput
              v-model="state.slug"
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
                v-model="state.timezone"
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
                v-model="state.default_locale"
                :items="localeItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>
          </div>
        </section>

        <section class="space-y-5">
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("platform.schools.form.administrator") }}
            </h3>

            <p class="text-sm text-muted">
              {{ t("platform.schools.form.administratorHint") }}
            </p>
          </div>

          <PlatformAdministratorFields
            v-model:name="state.admin_name"
            v-model:email="state.admin_email"
          />
        </section>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('platform.schools.create')"
            icon="i-lucide-plus"
            :disabled="!ready"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
