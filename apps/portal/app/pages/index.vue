<script lang="ts" setup>
import type { ButtonProps } from "@nuxt/ui";

definePageMeta({
  pageWidth: "full",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { loggedIn } = useUserSession();
const { name: tenantName } = useTenant();
const levels = useEducationLevels();

const primaryLink = computed<ButtonProps>(() => loggedIn.value
  ? {
      label: t("home.hero.dashboard"),
      to: localePath("dashboard"),
      trailingIcon: "i-lucide-arrow-right",
      size: "lg",
    }
  : {
      label: t("nav.getStarted"),
      to: localePath("auth-signup"),
      trailingIcon: "i-lucide-arrow-right",
      size: "lg",
    });

const secondaryLink = computed<ButtonProps>(() => loggedIn.value
  ? {
      label: t("home.stages.cta"),
      to: localePath("programmes"),
      color: "neutral",
      variant: "outline",
      size: "lg",
    }
  : {
      label: t("common.signIn"),
      to: localePath("auth-login"),
      color: "neutral",
      variant: "outline",
      size: "lg",
    });

const heroHighlights = computed<{ label: string; icon: string }[]>(() => [
  {
    label: t("home.hero.highlights.selfHosted"),
    icon: "i-lucide:shield-house",
  },
  {
    label: t("home.hero.highlights.multilingual"),
    icon: "i-lucide-languages",
  },
  {
    label: t("home.hero.highlights.isolated"),
    icon: "i-heroicons:server-stack-16-solid",
  },
]);

// const heroHighlights = computed<string[]>(() => [
//   t("home.hero.highlights.selfHosted"),
//   t("home.hero.highlights.multilingual"),
//   t("home.hero.highlights.isolated"),
// ]);

const audiences = computed(() =>
  (["learners", "families", "staff"] as const).map((key, index) => ({
    key,
    number: String(index + 1).padStart(2, "0"),
    icon: {
      learners: "i-lucide-backpack",
      families: "i-lucide-users",
      staff: "i-lucide-briefcase",
    }[key],
    title: t(`home.audiences.${key}.title`),
    description: t(`home.audiences.${key}.description`),
  })),
);

const domainPoints = computed<string[]>(() => [
  t("home.bento.domains.points.host"),
  t("home.bento.domains.points.cookies"),
  t("home.bento.domains.points.smtp"),
]);

const identityPoints = computed<string[]>(() => [
  t("home.bento.identity.points.passwords"),
  t("home.bento.identity.points.verification"),
  t("home.bento.identity.points.sessions"),
]);

const steps = computed(() =>
  (["account", "verify", "signIn"] as const).map((key, index) => ({
    key,
    number: String(index + 1).padStart(2, "0"),
    title: t(`home.start.${key}.title`),
    description: t(`home.start.${key}.description`),
  })),
);
</script>

<template>
  <div>
    <!-- Hero: 12-column asymmetric split filling desktop viewport -->
    <section class="bg-default">
      <UContainer class="py-14 sm:py-20 lg:py-24">
        <div class="items-center gap-10 lg:gap-12 grid lg:grid-cols-12">
          <div class="space-y-6 lg:col-span-5">
            <div class="flex animate-rise">
              <p class="inline-flex items-center gap-2 bg-default shadow-xs px-3.5 py-1 border border-default rounded-full font-medium text-muted text-xs">
                <span class="bg-primary rounded-full size-1.5" />

                <span>{{ tenantName || t("home.hero.eyebrow") }}</span>
              </p>
            </div>

            <h1
              class="text-highlighted animate-rise type-display"
              style="--delay: 1"
            >
              {{ t("home.hero.titlePrimary") }}

              <span class="inline-block relative text-primary">
                {{ t("home.hero.titleAccent") }}

                <DoodleUnderline class="-bottom-1.5 left-0 absolute w-full h-3 text-primary/80" />
              </span>
            </h1>

            <p
              class="text-muted sm:text-lg animate-rise type-lead"
              style="--delay: 2"
            >
              {{ t("home.hero.lead") }}
            </p>

            <div
              class="flex flex-wrap xl:flex-nowrap items-center gap-3 pt-1 animate-rise"
              style="--delay: 2"
            >
              <UButton v-bind="primaryLink" />

              <UButton v-bind="secondaryLink" />

              <DoodleSpark
                variant="arrow"
                class="hidden xl:block w-14 text-primary/65 shrink-0"
              />
            </div>

            <ul
              class="flex flex-wrap gap-x-5 gap-y-2 pt-5 border-default border-t text-muted text-xs animate-rise"
              style="--delay: 3"
            >
              <li
                v-for="item in heroHighlights"
                :key="item.label"
                class="flex items-center gap-1.5"
              >
                <UIcon
                  :name="item.icon"
                  class="size-4 text-primary shrink-0"
                />

                <span>{{ item.label }}</span>
              </li>
            </ul>
          </div>

          <div class="lg:col-span-7">
            <HomePortalPreview
              class="animate-rise"
              style="--delay: 2"
            />
          </div>
        </div>
      </UContainer>
    </section>

    <!-- 6-stage precision index band -->
    <section class="bg-muted/35 border-default border-y">
      <UContainer class="px-0 sm:px-6 lg:px-8">
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x divide-default">
          <ULink
            v-for="(level, index) in levels"
            :key="level.key"
            v-reveal="{ delay: index * 45 }"
            :to="localePath('programmes')"
            class="group flex flex-col gap-3 hover:bg-default p-5 lg:px-5 lg:py-6 border-default border-r sm:border-r lg:border-r-0 border-b lg:border-b-0 transition-colors"
          >
            <div class="flex justify-between items-center gap-2">
              <UIcon
                :name="level.icon"
                class="size-6 text-primary"
              />

              <span class="tabular-nums text-muted text-xs">
                {{ String(index + 1).padStart(2, "0") }}
              </span>
            </div>

            <div class="space-y-1">
              <p class="font-semibold text-highlighted group-hover:text-primary text-sm transition-colors">
                {{ level.title }}
              </p>

              <p class="text-muted text-xs">
                {{ level.stage }}
              </p>
            </div>
          </ULink>
        </div>
      </UContainer>
    </section>

    <!-- Asymmetric 12-column architectural bento -->
    <UContainer class="space-y-12 py-20 sm:py-28">
      <div
        v-reveal
        class="space-y-3 max-w-2xl"
      >
        <p class="text-primary type-eyebrow">
          {{ t("home.bento.eyebrow") }}
        </p>

        <h2 class="text-highlighted type-section">
          {{ t("home.bento.title") }}
        </h2>

        <p class="text-muted sm:text-lg type-lead">
          {{ t("home.bento.description") }}
        </p>
      </div>

      <div class="gap-5 grid lg:grid-cols-12">
        <!-- Role breakdown -->
        <div
          v-reveal="{ delay: 0 }"
          class="flex flex-col justify-between gap-6 lg:col-span-7 p-7 sm:p-8 surface"
        >
          <div class="space-y-2">
            <h3 class="text-highlighted type-card-title">
              {{ t("home.audiences.title") }}
            </h3>

            <p class="text-muted text-sm leading-relaxed">
              {{ t("home.audiences.description") }}
            </p>
          </div>

          <ul class="border-default border-t divide-y divide-default">
            <li
              v-for="audience in audiences"
              :key="audience.key"
              class="items-start gap-4 grid grid-cols-[1.5rem_1fr_auto] py-5 first:pt-5 last:pb-0"
            >
              <UIcon
                :name="audience.icon"
                class="mt-0.5 size-5 text-primary"
              />

              <div class="space-y-1">
                <p class="font-semibold text-highlighted">
                  {{ audience.title }}
                </p>

                <p class="text-muted text-sm leading-relaxed">
                  {{ audience.description }}
                </p>
              </div>

              <span class="tabular-nums text-dimmed text-xs">
                {{ audience.number }}
              </span>
            </li>
          </ul>
        </div>

        <!-- Dedicated institution domains (ink contrast panel) -->
        <div
          v-reveal="{ delay: 70 }"
          class="flex flex-col justify-between gap-6 lg:col-span-5 p-7 sm:p-8 rounded-xl panel-ink"
        >
          <div class="space-y-3">
            <div class="flex justify-between items-start gap-3">
              <UIcon
                name="i-lucide-globe"
                class="size-6 text-ink-accent"
              />

              <DoodleSpark
                variant="loop"
                class="opacity-70 w-12 text-ink-accent"
              />
            </div>

            <h3 class="text-ink-highlighted type-card-title">
              {{ t("home.bento.domains.title") }}
            </h3>

            <p class="text-ink-muted text-sm leading-relaxed">
              {{ t("home.bento.domains.description") }}
            </p>
          </div>

          <DoodleCampusSketch
            variant="admissions"
            class="mx-auto w-52 text-ink-default"
            style="--ui-primary: var(--ink-accent)"
          />

          <ul class="border-ink-default border-t divide-y divide-ink-default">
            <li
              v-for="point in domainPoints"
              :key="point"
              class="flex items-center gap-3 py-3.5 last:pb-0 font-medium text-ink-toned text-sm"
            >
              <UIcon
                name="i-lucide-check"
                class="size-4 text-ink-accent shrink-0"
              />

              <span>{{ point }}</span>
            </li>
          </ul>
        </div>

        <!-- Self-hosted identity -->
        <div
          v-reveal="{ delay: 40 }"
          class="flex flex-col justify-between gap-6 lg:col-span-5 p-7 sm:p-8 surface"
        >
          <div class="space-y-3">
            <UIcon
              name="i-lucide-shield-check"
              class="size-6 text-primary"
            />

            <h3 class="text-highlighted type-card-title">
              {{ t("home.bento.identity.title") }}
            </h3>

            <p class="text-muted text-sm leading-relaxed">
              {{ t("home.bento.identity.description") }}
            </p>
          </div>

          <DoodleEditorialScene
            variant="shield"
            class="mx-auto w-56 sm:w-64 text-muted"
          />

          <ul class="border-default border-t divide-y divide-default">
            <li
              v-for="point in identityPoints"
              :key="point"
              class="flex items-center gap-3 py-3.5 last:pb-0 font-medium text-highlighted text-sm"
            >
              <UIcon
                name="i-lucide-check"
                class="size-4 text-primary shrink-0"
              />

              <span>{{ point }}</span>
            </li>
          </ul>
        </div>

        <!-- Every stage, one model -->
        <div
          v-reveal="{ delay: 100 }"
          class="flex flex-col justify-between gap-6 lg:col-span-7 p-7 sm:p-8 surface"
        >
          <div class="flex flex-wrap justify-between items-start gap-4">
            <div class="space-y-2 max-w-md">
              <h3 class="text-highlighted type-card-title">
                {{ t("home.stages.title") }}
              </h3>

              <p class="text-muted text-sm leading-relaxed">
                {{ t("home.stages.description") }}
              </p>
            </div>

            <UButton
              :label="t('home.stages.cta')"
              :to="localePath('programmes')"
              trailing-icon="i-lucide-arrow-right"
              color="neutral"
              variant="link"
              class="-ms-2.5 lg:ms-0"
            />
          </div>

          <DoodleEditorialScene
            variant="community"
            class="mx-auto w-full max-w-140 text-muted"
          />

          <ul class="gap-x-6 gap-y-4 grid sm:grid-cols-2 pt-5 border-default border-t">
            <li
              v-for="level in levels"
              :key="level.key"
              class="flex items-start gap-3"
            >
              <UIcon
                :name="level.icon"
                class="mt-0.5 size-4 text-primary shrink-0"
              />

              <div class="space-y-0.5">
                <p class="font-medium text-highlighted text-sm">
                  {{ level.title }}
                </p>

                <p class="text-muted text-xs">
                  {{ level.stage }}
                </p>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </UContainer>

    <!-- Onboarding timeline -->
    <section class="bg-muted/30 border-default border-t">
      <UContainer class="lg:items-start gap-12 grid lg:grid-cols-12 py-20 sm:py-28">
        <div
          v-reveal
          class="space-y-4 lg:col-span-5"
        >
          <p class="text-primary type-eyebrow">
            {{ t("home.start.eyebrow") }}
          </p>

          <h2 class="text-highlighted type-section">
            {{ t("home.start.title") }}
          </h2>

          <p class="text-muted text-base leading-relaxed">
            {{ t("home.start.description") }}
          </p>

          <UButton
            :label="t('home.start.cta')"
            :to="localePath('admissions')"
            trailing-icon="i-lucide-arrow-right"
            color="neutral"
            variant="link"
            class="-ms-2.5"
          />

          <DoodleCampusSketch
            variant="classroom"
            class="mt-6 w-72 max-w-full sm:w-80 text-muted"
          />
        </div>

        <ol
          v-reveal="{ delay: 80 }"
          class="lg:col-span-7 divide-y divide-default overflow-hidden surface"
        >
          <li
            v-for="step in steps"
            :key="step.key"
            class="gap-4 grid grid-cols-[2.75rem_1fr] p-6 sm:p-7"
          >
            <span class="font-semibold tabular-nums text-primary text-sm">
              {{ step.number }}
            </span>

            <div class="space-y-1">
              <h3 class="font-semibold text-highlighted">
                {{ step.title }}
              </h3>

              <p class="text-muted text-sm leading-relaxed">
                {{ step.description }}
              </p>
            </div>
          </li>
        </ol>
      </UContainer>
    </section>

    <!-- Dark ink closing CTA band -->
    <UContainer class="py-16 sm:py-20">
      <div
        v-reveal="{ direction: 'scale' }"
        class="flex lg:flex-row flex-col lg:justify-between lg:items-center gap-8 p-8 sm:p-12 lg:p-14 rounded-2xl panel-ink"
      >
        <div class="space-y-3">
          <h2 class="text-ink-highlighted type-section">
            {{ t("home.cta.titlePrimary") }}
            <span class="inline-block relative text-ink-accent">
              {{ t("home.cta.titleAccent") }}

              <DoodleUnderline class="-bottom-1 left-0 absolute w-full h-2.5 text-ink-accent" />
            </span>

            <DoodleSpark
              variant="burst"
              class="inline-block opacity-80 ms-2 size-7 text-ink-accent align-top"
            />
          </h2>

          <p class="max-w-xl text-ink-muted">
            {{ t("home.cta.description") }}
          </p>
        </div>

        <div class="flex flex-wrap gap-3 shrink-0">
          <UButton v-bind="primaryLink" />

          <UButton
            :label="t('home.help.cta')"
            :to="localePath('help')"
            color="neutral"
            variant="outline"
            size="lg"
            class="bg-ink-elevated hover:bg-ink-accented shadow-none ring-ink-accented text-ink-highlighted"
          />
        </div>
      </div>
    </UContainer>
  </div>
</template>
