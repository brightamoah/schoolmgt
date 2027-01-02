<script lang="ts" setup>
import type { ApplicationReceiptResponse, PublicIntake, SubmitApplicationInput } from "@athena/contracts";
import { useClipboard } from "@vueuse/core";

definePageMeta({
  pageTitle: "applications.public.title",
  pageDescription: "applications.public.description",
  pageWidth: "full",
});

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { show } = useServerToast();
const { copy, copied } = useClipboard({ copiedDuring: 2000 });

const sending = ref<boolean>(false);
const failure = ref<string>("");
const receipt = ref<ApplicationReceiptResponse["data"] | null>(null);

const { data, status, error, refresh } = useCachedFetch<{ data: PublicIntake[] }>("/api/admissions/intakes", {
  key: "public-intakes",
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

async function copyReference() {
  if (!receipt.value) return;
  await copy(receipt.value.reference);
  show({
    kind: "success",
    title: t("applications.track.referenceCopied"),
    description: receipt.value.reference,
  });
}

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
  <div>
    <section class="border-b border-default bg-muted/35">
      <UContainer class="py-5 sm:py-7">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
            <ULink
              :to="localePath('/admissions')"
              class="inline-flex items-center gap-1.5 transition-colors hover:text-highlighted"
            >
              <UIcon
                name="i-lucide-arrow-left"
                class="size-3.5"
              />

              <span>{{ t("admissions.title") }}</span>
            </ULink>

            <span
              class="text-dimmed"
              aria-hidden="true"
            >
              /
            </span>

            <span class="truncate text-highlighted">
              {{ t("applications.public.title") }}
            </span>
          </div>

          <h1 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
            {{ t("applications.public.title") }}
          </h1>

          <p class="max-w-2xl text-sm text-muted sm:text-base">
            {{ t("applications.public.description") }}
          </p>
        </div>
      </UContainer>
    </section>

    <UContainer class="py-6 sm:py-8">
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
          class="surface mx-auto max-w-2xl space-y-5 p-5 sm:p-8"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3">
              <UIcon
                name="i-lucide-circle-check"
                class="mt-0.5 size-7 shrink-0 text-success"
              />

              <div class="space-y-1">
                <h2 class="type-section text-highlighted">
                  {{ t("applications.public.doneTitle") }}
                </h2>

                <p class="text-sm text-muted">
                  {{ t("applications.public.doneDescription", { reference: receipt.reference }) }}
                </p>
              </div>
            </div>

            <UButton
              :label="receipt.reference"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              :aria-label="t('applications.track.copyReference')"
              color="neutral"
              variant="outline"
              size="sm"
              class="tabular-nums"
              @click="copyReference"
            />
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
            class="w-full justify-center sm:w-auto"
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
          class="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
        >
          <div class="surface min-w-0 p-4 sm:p-6 lg:p-8">
            <ApplicationsForm
              :intakes="options"
              :submit-label="t('applications.public.send')"
              :pending="sending"
              @submit="submit"
            >
              <template #before-submit>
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
                />
              </template>
            </ApplicationsForm>
          </div>

          <aside class="min-w-0 space-y-4 lg:sticky lg:top-24">
            <section class="surface overflow-hidden">
              <div class="flex items-center justify-between gap-2 border-b border-default px-4 py-3 sm:px-5">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t("applications.public.openIntakes") }}
                </h2>

                <UBadge
                  :label="String(intakes.length)"
                  color="primary"
                  variant="subtle"
                  size="sm"
                />
              </div>

              <ul class="divide-y divide-default">
                <li
                  v-for="intake in intakes"
                  :key="intake.id"
                  class="space-y-1.5 px-4 py-3.5 text-sm sm:px-5"
                >
                  <p class="font-medium text-highlighted">
                    {{ intake.institution_name }}
                  </p>

                  <p class="text-xs text-muted">
                    {{ intake.name }} · {{ intake.year_name }}
                  </p>

                  <p class="inline-flex items-center gap-1.5 text-xs text-muted tabular-nums">
                    <UIcon
                      name="i-lucide-calendar"
                      class="size-3.5 shrink-0 text-primary"
                    />

                    <span>{{ t("applications.public.closesOn", { date: formatDay(intake.closes_on, locale) }) }}</span>
                  </p>

                  <p
                    v-if="intake.instructions"
                    class="mt-1.5 whitespace-pre-line rounded-md bg-muted/40 p-2.5 text-xs leading-relaxed text-default"
                  >
                    {{ intake.instructions }}
                  </p>
                </li>
              </ul>
            </section>

            <UButton
              :label="t('admissions.questions')"
              :to="localePath('/help')"
              icon="i-lucide-circle-help"
              color="neutral"
              variant="outline"
              block
            />
          </aside>
        </div>
      </div>
    </UContainer>
  </div>
</template>
