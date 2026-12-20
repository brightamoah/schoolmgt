<script lang="ts" setup>
import type { AccordionItem } from "@nuxt/ui";

definePageMeta({
  pageTitle: "help.title",
  pageDescription: "help.description",
  pageWidth: "lg",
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
  <div class="space-y-14">
    <UAccordion
      :items="items"
      :ui="{
        item: 'border-b border-default last:border-b',
        trigger: 'py-5 text-base font-semibold text-highlighted',
        body: 'pb-5 text-base leading-relaxed text-muted',
      }"
      class="border-t border-default"
    />

    <section class="space-y-5">
      <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        {{ t("help.shortcutsTitle") }}
      </h2>

      <div class="flex flex-wrap gap-3">
        <UButton
          v-for="shortcut in shortcuts"
          :key="shortcut.key"
          :label="shortcut.label"
          :to="shortcut.to"
          :icon="shortcut.icon"
          color="neutral"
          variant="outline"
        />
      </div>
    </section>

    <section class="space-y-2 border-t border-default pt-10">
      <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        {{ t("help.contactTitle") }}
      </h2>

      <p class="leading-relaxed text-muted">
        {{ t("help.contactDescription") }}
      </p>
    </section>
  </div>
</template>
