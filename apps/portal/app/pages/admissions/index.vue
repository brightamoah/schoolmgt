<script lang="ts" setup>
definePageMeta({
  pageTitle: "admissions.title",
  pageDescription: "admissions.description",
  pageWidth: "full",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { selfSignupEnabled } = useTenant();

const steps = computed(() =>
  ([
    "enquire",
    "apply",
    "review",
    "offer",
    "enrol",
  ] as const).map((key, index) => ({
    key,
    number: String(index + 1).padStart(2, "0"),
    title: t(`admissions.steps.${key}.title`),
    description: t(`admissions.steps.${key}.description`),
  })),
);

const documents = computed<string[]>(() =>
  ([
    "identity",
    "reports",
    "photo",
    "guardian",
    "medical",
  ] as const).map(key =>
    t(`admissions.documents.${key}`),
  ),
);
</script>

<template>
  <div>
    <section class="border-b border-default bg-muted/35">
      <UContainer class="py-5 sm:py-7">
        <div class="space-y-3">
          <div class="flex items-center gap-2 text-xs text-muted">
            <ULink
              :to="localePath('/')"
              class="inline-flex items-center gap-1.5 transition-colors hover:text-highlighted"
            >
              <UIcon
                name="i-lucide-arrow-left"
                class="size-3.5"
              />

              <span>{{ t("app.name") }}</span>
            </ULink>

            <span
              class="text-dimmed"
              aria-hidden="true"
            >
              /
            </span>

            <span class="truncate text-highlighted">
              {{ t("admissions.title") }}
            </span>
          </div>

          <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div class="max-w-2xl space-y-1.5">
              <h1 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
                {{ t("admissions.title") }}
              </h1>

              <p class="text-sm text-muted sm:text-base">
                {{ t("admissions.description") }}
              </p>
            </div>

            <div class="flex shrink-0 flex-wrap items-center gap-2.5">
              <UButton
                :label="t('applications.public.apply')"
                :to="localePath('/admissions/apply')"
                trailing-icon="i-lucide-arrow-right"
                size="xl"
                class="w-full justify-center sm:w-auto"
              />

              <UButton
                v-if="selfSignupEnabled"
                :label="t('admissions.createAccount')"
                :to="localePath('/auth/signup')"
                color="neutral"
                variant="outline"
                size="lg"
                class="w-full justify-center sm:w-auto"
              />
            </div>
          </div>
        </div>
      </UContainer>
    </section>

    <UContainer class="py-7 sm:py-10">
      <div class="grid items-start gap-8 lg:grid-cols-[1.45fr_0.85fr]">
        <section class="space-y-5">
          <h2 class="type-section text-highlighted">
            {{ t("admissions.stepsTitle") }}
          </h2>

          <ol
            v-reveal
            class="surface divide-y divide-default overflow-hidden"
          >
            <li
              v-for="step in steps"
              :key="step.key"
              class="grid grid-cols-[2.5rem_1fr] gap-4 p-5"
            >
              <span class="text-sm font-semibold tabular-nums text-primary">
                {{ step.number }}
              </span>

              <div class="space-y-1">
                <h3 class="font-semibold text-highlighted">
                  {{ step.title }}
                </h3>

                <p class="text-sm leading-relaxed text-muted">
                  {{ step.description }}
                </p>
              </div>
            </li>
          </ol>

          <div
            v-reveal
            class="surface flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="space-y-0.5">
              <h3 class="font-semibold text-highlighted">
                {{ t("applications.public.title") }}
              </h3>

              <p class="text-sm text-muted">
                {{ t("applications.public.description") }}
              </p>
            </div>

            <UButton
              :label="t('applications.public.apply')"
              :to="localePath('/admissions/apply')"
              trailing-icon="i-lucide-arrow-right"
              size="lg"
              class="shrink-0 justify-center"
            />
          </div>
        </section>

        <aside
          v-reveal="{ delay: 80 }"
          class="space-y-4 lg:sticky lg:top-24"
        >
          <div class="surface space-y-4 p-5 sm:p-6">
            <DoodleCampusSketch
              variant="admissions"
              class="mx-auto w-48 text-muted"
            />

            <div class="space-y-1">
              <h2 class="type-card-title text-highlighted">
                {{ t("admissions.documentsTitle") }}
              </h2>

              <p class="text-sm text-muted">
                {{ t("admissions.documentsDescription") }}
              </p>
            </div>

            <ul class="space-y-2.5 border-t border-default pt-4">
              <li
                v-for="document in documents"
                :key="document"
                class="flex items-start gap-2.5 text-sm"
              >
                <UIcon
                  name="i-lucide-check"
                  class="mt-0.5 size-4 shrink-0 text-primary"
                />

                <span class="text-default">
                  {{ document }}
                </span>
              </li>
            </ul>
          </div>

          <UAlert
            icon="i-lucide-info"
            color="neutral"
            variant="subtle"
            :description="t('admissions.note')"
          />

          <UButton
            :label="t('admissions.questions')"
            :to="localePath('/help')"
            color="neutral"
            variant="outline"
            icon="i-lucide-circle-help"
            size="lg"
            block
          />
        </aside>
      </div>
    </UContainer>
  </div>
</template>
