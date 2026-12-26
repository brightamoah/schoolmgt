<script lang="ts" setup>
import type { AccordionItem } from "@nuxt/ui";

definePageMeta({
  pageTitle: "help.title",
  pageDescription: "help.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();

const QUESTIONS = [
  "account",
  "signIn",
  "forgot",
  "verify",
  "otherSchool",
  "language",
  "security",
] as const;

const items = computed<AccordionItem[]>(() =>
  QUESTIONS.map(key => ({
    value: key,
    label: t(`help.faq.${key}.question`),
    content: t(`help.faq.${key}.answer`),
  })),
);

const shortcuts = computed(() => [
  {
    key: "signIn",
    label: t("common.signIn"),
    to: localePath("/auth/login"),
    icon: "i-lucide-log-in",
  },
  {
    key: "forgot",
    label: t("auth.login.forgot"),
    to: localePath("/auth/forgot-password"),
    icon: "i-lucide-key-round",
  },
  {
    key: "verify",
    label: t("help.resendVerification"),
    to: localePath("/auth/verify-email"),
    icon: "i-lucide-mail-check",
  },
]);
</script>

<template>
  <div class="grid items-start gap-8 lg:grid-cols-[1fr_24rem]">
    <div
      v-reveal
      class="surface px-6"
    >
      <UAccordion
        :items="items"
        :ui="{
          item: 'border-b border-default last:border-b-0',
          trigger: 'py-5 text-base font-semibold text-highlighted',
          body: 'pb-5 text-sm leading-relaxed text-muted',
        }"
      />
    </div>

    <aside
      v-reveal="{ delay: 80 }"
      class="space-y-5 lg:sticky lg:top-24"
    >
      <div class="surface overflow-hidden">
        <div class="border-b border-default px-5 py-3.5">
          <h2 class="type-card-title text-highlighted">
            {{ t("help.shortcutsTitle") }}
          </h2>
        </div>

        <ul class="divide-y divide-default">
          <li
            v-for="shortcut in shortcuts"
            :key="shortcut.key"
          >
            <ULink
              :to="shortcut.to"
              class="group flex items-center gap-3 px-5 py-3.5 text-sm font-medium text-highlighted transition-colors hover:bg-muted/50"
            >
              <UIcon
                :name="shortcut.icon"
                class="size-4 shrink-0 text-primary"
              />

              <span class="min-w-0 flex-1 truncate">
                {{ shortcut.label }}
              </span>

              <UIcon
                name="i-lucide-arrow-right"
                class="size-4 shrink-0 text-dimmed transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </ULink>
          </li>
        </ul>
      </div>

      <div class="surface space-y-4 p-6">
        <DoodleCampusSketch
          variant="support"
          class="mx-auto w-60 text-muted"
        />

        <div class="space-y-2">
          <h2 class="type-card-title text-highlighted">
            {{ t("help.contactTitle") }}
          </h2>

          <p class="text-sm leading-relaxed text-muted">
            {{ t("help.contactDescription") }}
          </p>
        </div>
      </div>
    </aside>
  </div>
</template>
