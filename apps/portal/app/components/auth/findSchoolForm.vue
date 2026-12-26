<script lang="ts" setup>
import { schoolHost } from "@athena/contracts";

/** Every school signs in at its own address; this opens it. */
const { t } = useI18n();
const localePath = useLocalePath();
const config = useRuntimeConfig();
const url = useRequestURL();

const suffix = computed<string>(() => config.public.schoolHostSuffix || (import.meta.dev
  ? ".localhost"
  : `.${url.hostname}`));

const state = reactive<{ school: string }>({ school: "" });
const errorMessage = ref<string>("");
const pending = ref<boolean>(false);

async function open() {
  const slug = schoolSlugFrom(state.school, suffix.value);
  errorMessage.value = slug
    ? ""
    : t("auth.findSchool.invalid");
  if (!slug) return;

  pending.value = true;
  const port = url.port && `:${url.port}`;
  await navigateTo(`${url.protocol}//${schoolHost(slug, suffix.value)}${port}${localePath("/auth/login")}`, { external: true });
}
</script>

<template>
  <UForm
    :state="state"
    class="space-y-5"
    @submit="open"
  >
    <UFormField
      :label="t('auth.findSchool.label')"
      :help="t('auth.findSchool.help')"
      :error="errorMessage || undefined"
      name="school"
      required
    >
      <UInput
        v-model="state.school"
        icon="i-lucide-school"
        autocapitalize="none"
        autocomplete="off"
        spellcheck="false"
        :placeholder="t('placeholders.schoolSlug')"
        size="lg"
        class="w-full"
        required
      />
    </UFormField>

    <UButton
      type="submit"
      :label="t('auth.findSchool.submit')"
      trailing-icon="i-lucide-arrow-right"
      :loading="pending"
      size="lg"
      block
    />
  </UForm>
</template>
