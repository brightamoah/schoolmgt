<script lang="ts" setup>
import type { ApplicationReceiptResponse, PublicIntake, SubmitApplicationInput } from "@athena/contracts";

definePageMeta({
  pageTitle: "applications.public.title",
  pageDescription: "applications.public.description",
  pageWidth: "lg",
});

const { t, locale } = useI18n();
const localePath = useLocalePath();

const sending = ref<boolean>(false);
const failure = ref<string>("");
const receipt = ref<ApplicationReceiptResponse["data"] | null>(null);

const { data, status, error, refresh } = useFetch<{ data: PublicIntake[] }>("/api/admissions/intakes", {
  method: "GET",
  key: "public-intakes",
  lazy: true,
});
const intakes = computed<PublicIntake[]>(() => data.value?.data ?? []);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);

const options = computed(() => intakes.value.map(item => ({
  id: item.id,
  label: `${item.institution_name} · ${item.name}`,
  country: item.country,
  levelTerm: item.level_term,
  levels: item.levels,
})));
const humanCheck = useTemplateRef<{ headers: () => Promise<Record<string, string>> }>("humanCheck");
const trackLink = computed(() => receipt.value
  ? `${localePath("/admissions/track")}#${receipt.value.token}`
  : "");

async function submit(input: SubmitApplicationInput) {
  sending.value = true;
  failure.value = "";
  try {
    const result = await $fetch<ApplicationReceiptResponse>("/api/admissions/applications", {
      method: "POST",
      headers: await humanCheck.value?.headers() ?? {},
      body: input,
    });
    receipt.value = result.data;
    window.scrollTo({ top: 0 });
  }
  catch (cause) {
    failure.value = messageFromError(cause, t("applications.public.sendError"));
  }
  finally {
    sending.value = false;
  }
}
</script>

<template>
  <div v-auto-animate>
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="4"
    />

    <AppLoadError
      v-else-if="error"
      key="error"
      :title="t('applications.public.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <section
      v-else-if="receipt"
      key="done"
      class="surface space-y-5 p-8"
    >
      <UIcon
        name="i-lucide-circle-check"
        class="size-8 text-success"
      />

      <div class="space-y-1.5">
        <h2 class="type-section text-highlighted">
          {{ t("applications.public.doneTitle") }}
        </h2>

        <p class="text-muted">
          {{ t("applications.public.doneDescription", { reference: receipt.reference }) }}
        </p>
      </div>

      <UAlert
        color="warning"
        variant="subtle"
        icon="i-lucide-link"
        :title="t('applications.public.linkTitle')"
        :description="t('applications.public.linkDescription')"
      />

      <UButton
        :label="t('applications.public.follow')"
        :to="trackLink"
        trailing-icon="i-lucide-arrow-right"
        size="lg"
      />
    </section>

    <AppEmpty
      v-else-if="intakes.length === 0"
      key="closed"
      icon="i-lucide-users-round"
      :title="t('applications.public.closed.title')"
      :description="t('applications.public.closed.description')"
      :actions="[{ label: t('nav.help'), to: localePath('/help'), color: 'neutral', variant: 'outline' }]"
      class="surface py-16"
    />

    <div
      v-else
      key="form"
      class="space-y-6"
    >
      <ul class="space-y-3">
        <li
          v-for="intake in intakes"
          :key="intake.id"
          class="border-s-2 border-primary ps-4 text-sm"
        >
          <p class="font-medium text-highlighted">
            {{ intake.institution_name }} · {{ intake.name }} ({{ intake.year_name }})
          </p>

          <p class="text-muted">
            {{ t("applications.public.closesOn", { date: formatDay(intake.closes_on, locale) }) }}
          </p>

          <p
            v-if="intake.instructions"
            class="mt-1 whitespace-pre-line text-default"
          >
            {{ intake.instructions }}
          </p>
        </li>
      </ul>

      <div class="surface p-6 sm:p-8">
        <ApplicationsForm
          :intakes="options"
          :submit-label="t('applications.public.send')"
          :pending="sending"
          @submit="submit"
        />

        <FormHumanCheck
          ref="humanCheck"
          action="application"
        />

        <UAlert
          v-if="failure"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="failure"
          class="mt-5"
        />
      </div>
    </div>
  </div>
</template>
