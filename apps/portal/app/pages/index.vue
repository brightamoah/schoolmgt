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

const heroActions = computed<ButtonProps[]>(() =>
  loggedIn.value
    ? [
        {
          label: t("home.hero.dashboard"),
          to: localePath("/admin/dashboard"),
          trailingIcon: "i-lucide-arrow-right",
        },
        {
          label: t("home.stages.cta"),
          to: localePath("/programmes"),
          color: "neutral",
          variant: "outline",
        },
      ]
    : [
        {
          label: t("nav.getStarted"),
          to: localePath("/auth/signup"),
          trailingIcon: "i-lucide-arrow-right",
        },
        {
          label: t("common.signIn"),
          to: localePath("/auth/login"),
          color: "neutral",
          variant: "outline",
        },
      ],
);

const identityHighlights = computed<string[]>(() => [
  t("home.bento.identity.points.passwords"),
  t("home.bento.identity.points.verification"),
  t("home.bento.identity.points.sessions"),
]);

const domainHighlights = computed<string[]>(() => [
  t("home.bento.domains.points.host"),
  t("home.bento.domains.points.cookies"),
  t("home.bento.domains.points.smtp"),
]);

const audiences = computed(() =>
  (["learners", "families", "staff"] as const).map(key => ({
    key,
    icon: {
      learners: "i-lucide-backpack",
      families: "i-lucide-users",
      staff: "i-lucide-briefcase",
    }[key],
    title: t(`home.audiences.${key}.title`),
    description: t(`home.audiences.${key}.description`),
  })),
);

const steps = computed(() =>
  (["account", "verify", "signIn"] as const).map((key, index) => ({
    key,
    number: String(index + 1).padStart(2, "0"),
    title: t(`home.start.${key}.title`),
    description: t(`home.start.${key}.description`),
  })),
);

const ctaPrimary = computed<ButtonProps>(() =>
  loggedIn.value
    ? {
        label: t("home.hero.dashboard"),
        to: localePath("/admin/dashboard"),
        trailingIcon: "i-lucide-arrow-right",
      }
    : {
        label: t("nav.getStarted"),
        to: localePath("/auth/signup"),
        trailingIcon: "i-lucide-arrow-right",
      },
);
</script>

<template>
  <div>
    <section class="border-b border-default">
      <UContainer class="py-20 text-center sm:py-28 lg:py-32">
        <div class="mx-auto max-w-4xl space-y-7">
          <div class="flex justify-center">
            <UBadge
              :label="tenantName || t('home.hero.eyebrow')"
              icon="i-lucide-school"
              color="neutral"
              variant="outline"
              size="md"
              class="rounded-full px-3.5 py-1 font-mono text-xs"
            />
          </div>

          <h1 class="text-4xl font-medium leading-[1.08] tracking-tight sm:text-6xl lg:text-[4.25rem]">
            <span class="block text-highlighted">
              {{ t("home.hero.titlePrimary") }}
            </span>

            <span class="block text-primary">
              {{ t("home.hero.titleAccent") }}
            </span>
          </h1>

          <p class="mx-auto max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
            {{ t("home.hero.lead") }}
          </p>

          <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
            <UButton
              v-for="action in heroActions"
              :key="String(action.label)"
              v-bind="action"
              size="lg"
            />
          </div>
        </div>

        <div class="mx-auto mt-14 max-w-4xl border-t border-default/60 pt-8">
          <p class="font-mono text-xs uppercase tracking-wider text-dimmed">
            {{ t("home.hero.levelsLabel") }}
          </p>

          <ul class="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted">
            <li
              v-for="level in levels"
              :key="level.key"
              class="flex items-center gap-2"
            >
              <UIcon
                :name="level.icon"
                class="size-4 text-primary"
              />

              <span>{{ level.title }}</span>
            </li>
          </ul>
        </div>
      </UContainer>
    </section>

    <section>
      <UContainer class="py-16 sm:py-24">
        <div class="max-w-2xl space-y-3">
          <p class="font-mono text-xs uppercase tracking-wider text-primary">
            {{ t("home.bento.eyebrow") }}
          </p>

          <h2 class="text-3xl font-medium tracking-tight text-highlighted sm:text-4xl">
            {{ t("home.bento.title") }}
          </h2>

          <p class="text-base leading-relaxed text-muted sm:text-lg">
            {{ t("home.bento.description") }}
          </p>
        </div>

        <div class="mt-12 grid gap-4 lg:grid-cols-12">
          <div class="flex flex-col justify-between gap-6 rounded-xl border border-default bg-elevated/30 p-6 transition-colors hover:border-primary/40 lg:col-span-6">
            <div class="space-y-3">
              <div class="flex items-center gap-2.5">
                <UIcon
                  name="i-lucide-layers"
                  class="size-5 text-primary"
                />

                <h3 class="text-base font-semibold text-highlighted">
                  {{ t("home.stages.title") }}
                </h3>
              </div>

              <p class="text-sm leading-relaxed text-muted">
                {{ t("home.stages.description") }}
              </p>
            </div>

            <ul class="grid gap-x-6 gap-y-3 border-t border-default pt-5 sm:grid-cols-2">
              <li
                v-for="level in levels"
                :key="level.key"
                class="flex items-start gap-2.5"
              >
                <UIcon
                  :name="level.icon"
                  class="mt-0.5 size-4 shrink-0 text-primary"
                />

                <div>
                  <p class="text-sm font-medium text-highlighted">
                    {{ level.title }}
                  </p>

                  <p class="font-mono text-xs text-muted">
                    {{ level.stage }}
                  </p>
                </div>
              </li>
            </ul>

            <div>
              <UButton
                :label="t('home.stages.cta')"
                :to="localePath('/programmes')"
                trailing-icon="i-lucide-arrow-right"
                color="neutral"
                variant="link"
                class="px-0"
              />
            </div>
          </div>

          <div class="flex flex-col justify-between gap-6 rounded-xl border border-default bg-elevated/30 p-6 transition-colors hover:border-primary/40 md:col-span-6 lg:col-span-3">
            <div class="space-y-3">
              <div class="flex items-center gap-2.5">
                <UIcon
                  name="i-lucide-shield-check"
                  class="size-5 text-primary"
                />

                <h3 class="text-base font-semibold text-highlighted">
                  {{ t("home.bento.identity.title") }}
                </h3>
              </div>

              <p class="text-sm leading-relaxed text-muted">
                {{ t("home.bento.identity.description") }}
              </p>
            </div>

            <ul class="space-y-2.5 border-t border-default pt-5 text-sm text-muted">
              <li
                v-for="point in identityHighlights"
                :key="point"
                class="flex items-start gap-2"
              >
                <UIcon
                  name="i-lucide-check"
                  class="mt-0.5 size-4 shrink-0 text-primary"
                />

                <span>{{ point }}</span>
              </li>
            </ul>
          </div>

          <div class="flex flex-col justify-between gap-6 rounded-xl border border-default bg-elevated/30 p-6 transition-colors hover:border-primary/40 md:col-span-6 lg:col-span-3">
            <div class="space-y-3">
              <div class="flex items-center gap-2.5">
                <UIcon
                  name="i-lucide-globe"
                  class="size-5 text-primary"
                />

                <h3 class="text-base font-semibold text-highlighted">
                  {{ t("home.bento.domains.title") }}
                </h3>
              </div>

              <p class="text-sm leading-relaxed text-muted">
                {{ t("home.bento.domains.description") }}
              </p>
            </div>

            <ul class="space-y-2.5 border-t border-default pt-5 text-sm text-muted">
              <li
                v-for="point in domainHighlights"
                :key="point"
                class="flex items-start gap-2"
              >
                <UIcon
                  name="i-lucide-check"
                  class="mt-0.5 size-4 shrink-0 text-primary"
                />

                <span>{{ point }}</span>
              </li>
            </ul>
          </div>

          <div
            v-for="audience in audiences"
            :key="audience.key"
            class="space-y-3 rounded-xl border border-default bg-elevated/30 p-6 transition-colors hover:border-primary/40 lg:col-span-4"
          >
            <div class="flex items-center gap-2.5">
              <UIcon
                :name="audience.icon"
                class="size-5 text-primary"
              />

              <h3 class="text-base font-semibold text-highlighted">
                {{ audience.title }}
              </h3>
            </div>

            <p class="text-sm leading-relaxed text-muted">
              {{ audience.description }}
            </p>
          </div>
        </div>
      </UContainer>
    </section>

    <section class="border-t border-default">
      <UContainer class="py-16 sm:py-24">
        <div class="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div class="space-y-4 lg:col-span-5">
            <p class="font-mono text-xs uppercase tracking-wider text-primary">
              {{ t("home.start.eyebrow") }}
            </p>

            <h2 class="text-3xl font-medium tracking-tight text-highlighted sm:text-4xl">
              {{ t("home.start.title") }}
            </h2>

            <p class="text-base leading-relaxed text-muted">
              {{ t("home.start.description") }}
            </p>

            <div>
              <UButton
                :label="t('home.start.cta')"
                :to="localePath('/admissions')"
                trailing-icon="i-lucide-arrow-right"
                color="neutral"
                variant="link"
                class="px-0"
              />
            </div>
          </div>

          <ol class="divide-y divide-default border-y border-default lg:col-span-7">
            <li
              v-for="step in steps"
              :key="step.key"
              class="grid grid-cols-[3rem_1fr] gap-4 py-6"
            >
              <span class="font-mono text-sm font-medium text-primary">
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
        </div>
      </UContainer>
    </section>

    <section class="border-t border-default">
      <UContainer class="py-20 text-center sm:py-24">
        <div class="mx-auto max-w-2xl space-y-6">
          <h2 class="text-3xl font-medium tracking-tight sm:text-4xl">
            <span class="text-highlighted">
              {{ t("home.cta.titlePrimary") }}
            </span>

            {{ " " }}

            <span class="text-primary">
              {{ t("home.cta.titleAccent") }}
            </span>
          </h2>

          <p class="text-base leading-relaxed text-muted">
            {{ t("home.cta.description") }}
          </p>

          <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
            <UButton
              v-bind="ctaPrimary"
              size="lg"
            />

            <UButton
              :label="t('home.help.cta')"
              :to="localePath('/help')"
              color="neutral"
              variant="outline"
              size="lg"
            />
          </div>
        </div>
      </UContainer>
    </section>
  </div>
</template>
