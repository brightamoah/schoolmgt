<script lang="ts" setup>
import type { SchoolLinkResponse } from "@athena/contracts";

/** Every school signs in at its own address; this finds and opens it. */
const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

const state = reactive<{ school: string }>({
  school: String(route.query.school ?? "").slice(0, 500),
});
const errorMessage = ref<string>("");
const pending = ref<boolean>(false);

async function open() {
  if (!state.school.trim()) return;
  pending.value = true;
  errorMessage.value = "";

  try {
    const { data } = await $fetch<SchoolLinkResponse>("/api/schools/search", {
      query: { school: state.school },
    });
    await navigateTo(`${data.url}${localePath("/auth/login")}`, { external: true });
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("auth.findSchool.error"));
    pending.value = false;
  }
}

// A link can bring the school along: `/find-school?school=akoma`.
onMounted(open);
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
        maxlength="500"
        :placeholder="t('placeholders.schoolSearch')"
        size="lg"
        class="w-full"
        required
        @update:model-value="errorMessage = ''"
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

    <p class="text-sm text-muted">
      {{ t("requestSchool.newHere") }}

      <ULink
        :to="localePath('/request-school')"
        class="font-medium text-primary"
      >
        {{ t("requestSchool.ask") }}
      </ULink>
    </p>
  </UForm>
</template>
