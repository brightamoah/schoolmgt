<script setup lang="ts">
import type { NuxtError } from "#app";

const { error } = defineProps<{
  error: NuxtError;
}>();

const { t } = useI18n();
const localePath = useLocalePath();
const config = useRuntimeConfig();
const url = useRequestURL();

/** No school uses this address, so no link on this site would work either. */
const noSchool = computed<boolean>(() => error.statusText === "TENANT_NOT_FOUND");

/** People get words; codes such as `SERVICE_UNAVAILABLE` stay in the logs. */
const shown = computed<Partial<NuxtError>>(() => {
  if (noSchool.value) {
    return {
      status: 404,
      statusText: t("error.noSchoolTitle"),
      message: t("error.noSchoolText"),
    };
  }
  if (/^[A-Z]+(?:_[A-Z]+)+$/.test(error.statusText ?? "")) {
    return {
      status: error.status,
      statusText: t("error.unavailableTitle"),
      message: t("error.unavailableText"),
    };
  }
  return error;
});

useHead({
  title: () => `${shown.value.statusText || shown.value.message || error.status} · ${t("app.name")}`,
  meta: [
    { name: "robots", content: "noindex" },
  ],
});

const findSchoolUrl = computed<string>(() => {
  const origin = import.meta.dev
    ? `http://athena.localhost:${url.port}`
    : config.public.i18n.baseUrl;
  return new URL(localePath("/find-school"), String(origin)).href;
});
</script>

<template>
  <UApp>
    <div class="flex min-h-screen flex-col bg-default">
      <AppHeader v-if="!noSchool" />

      <UMain class="flex-1">
        <UError
          as="div"
          :error="shown"
          :clear="{ label: t('error.backHome'), color: 'primary', size: 'lg' }"
          :redirect="localePath('/')"
          :ui="{ statusCode: 'animate-rise font-semibold tracking-tight text-primary', statusMessage: 'animate-rise [--delay:1]', message: 'animate-rise [--delay:2]', links: 'animate-rise [--delay:3]' }"
        >
          <template #leading>
            <DoodleEditorialScene
              variant="compass"
              class="mx-auto mb-2 w-60 text-muted"
            />
          </template>

          <template
            v-if="noSchool"
            #links
          >
            <UButton
              :label="t('error.findSchool')"
              :to="findSchoolUrl"
              external
              trailing-icon="i-lucide-arrow-right"
              size="lg"
            />
          </template>
        </UError>
      </UMain>

      <AppFooter v-if="!noSchool" />
    </div>
  </UApp>
</template>
