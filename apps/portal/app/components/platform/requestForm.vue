<script lang="ts" setup>
import type { SchoolRequestInput } from "@athena/contracts";
import { schoolRequestInputSchema } from "@athena/contracts";

/** A school asks to join. Nothing is created until the owner console approves. */
const { t } = useI18n();
const localePath = useLocalePath();

const state = reactive<Required<SchoolRequestInput>>({
  name: "",
  slug: "",
  country_code: "GH",
  timezone: "Africa/Accra",
  default_locale: "en",
  admin_name: "",
  admin_email: "",
  phone: "",
  note: "",
});
const ready = computed<boolean>(() => schoolRequestInputSchema.safeParse(state).success);

const humanCheck = useTemplateRef<{ headers: () => Promise<Record<string, string>> }>("humanCheck");
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const sent = ref<boolean>(false);

async function submit() {
  if (!ready.value) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    await $fetch("/api/school-requests", {
      method: "POST",
      headers: await humanCheck.value?.headers() ?? {},
      body: { ...state },
    });
    sent.value = true;
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("requestSchool.error"));
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <AuthResult
    v-if="sent"
    icon="i-lucide-mail-check"
    :title="t('requestSchool.sentTitle')"
    :description="t('requestSchool.sent', { email: state.admin_email })"
  />

  <UForm
    v-else
    :state="state"
    class="space-y-8"
    @submit="submit"
  >
    <section class="space-y-5">
      <h3 class="text-base font-semibold text-highlighted">
        {{ t("platform.schools.form.school") }}
      </h3>

      <PlatformSchoolFields
        v-model:name="state.name"
        v-model:slug="state.slug"
        v-model:timezone="state.timezone"
        v-model:locale="state.default_locale"
      />

      <UFormField
        :label="t('requestSchool.country')"
        name="country_code"
        required
      >
        <FormCountrySelect v-model="state.country_code" />
      </UFormField>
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

      <UFormField
        :label="t('requestSchool.phone')"
        name="phone"
      >
        <UInput
          v-model="state.phone"
          type="tel"
          autocomplete="tel"
          :placeholder="t('placeholders.phone')"
          :maxlength="40"
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('requestSchool.note')"
        name="note"
      >
        <UTextarea
          v-model="state.note"
          :placeholder="t('placeholders.schoolRequestNote')"
          :maxlength="1000"
          :rows="3"
          class="w-full"
        />
      </UFormField>
    </section>

    <div
      v-auto-animate
      class="space-y-5"
    >
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errorMessage"
      />

      <FormHumanCheck
        ref="humanCheck"
        action="school-request"
      />

      <UButton
        type="submit"
        :label="t('requestSchool.submit')"
        :loading="pending"
        :disabled="!ready"
        size="lg"
        block
      />

      <UButton
        :label="t('requestSchool.haveOne')"
        :to="localePath('/find-school')"
        variant="link"
        size="sm"
        class="px-0"
      />
    </div>
  </UForm>
</template>
