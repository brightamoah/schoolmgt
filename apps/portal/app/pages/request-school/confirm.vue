<script lang="ts" setup>
import type { SchoolRequestConfirmedResponse } from "@athena/contracts";

definePageMeta({
  layout: "auth",
  pageTitle: "requestSchool.confirm.title",
});

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

const token = computed<string>(() => String(route.query.token ?? ""));
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const school = ref<string>("");

// A button, not an automatic request: mail programs open links on their own to check them.
async function confirmRequest() {
  pending.value = true;
  errorMessage.value = "";
  try {
    const { data } = await $fetch<SchoolRequestConfirmedResponse>("/api/school-requests/confirm", {
      method: "POST",
      body: { token: token.value },
    });
    school.value = data.name;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("requestSchool.confirm.error"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <AuthResult
    v-if="school"
    icon="i-lucide-circle-check"
    color="success"
    :title="t('requestSchool.confirm.doneTitle')"
    :description="t('requestSchool.confirm.done', { name: school })"
  />

  <div
    v-else
    v-auto-animate
    class="space-y-5"
  >
    <UAlert
      v-if="errorMessage || !token"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errorMessage || t('requestSchool.confirm.error')"
    />

    <p class="text-sm text-muted">
      {{ t("requestSchool.confirm.text") }}
    </p>

    <UButton
      :label="t('requestSchool.confirm.action')"
      :loading="pending"
      :disabled="!token"
      size="lg"
      block
      @click="confirmRequest"
    />

    <UButton
      v-if="errorMessage || !token"
      :label="t('requestSchool.confirm.again')"
      :to="localePath('/request-school')"
      variant="link"
      class="px-0"
    />
  </div>
</template>
