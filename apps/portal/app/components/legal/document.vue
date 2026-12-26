<script lang="ts" setup>
const { namespace, sections } = defineProps<{
  namespace: "privacy" | "terms";
  sections: readonly string[];
}>();

const { t } = useI18n();

const entries = computed(() =>
  sections.map((key, index) => ({
    key,
    id: `section-${key}`,
    number: String(index + 1).padStart(2, "0"),
    title: `${index + 1}. ${t(`${namespace}.sections.${key}.title`)}`,
    shortTitle: t(`${namespace}.sections.${key}.title`),
    body: t(`${namespace}.sections.${key}.body`),
  })),
);
</script>

<template>
  <div class="grid items-start gap-8 lg:grid-cols-[17rem_1fr]">
    <aside class="surface space-y-4 p-5 lg:sticky lg:top-24">
      <DoodleEditorialScene
        variant="scroll"
        class="mx-auto w-48 text-muted"
      />

      <p class="text-xs text-muted">
        {{ t("legal.updated", { date: t(`${namespace}.updated`) }) }}
      </p>

      <div class="space-y-2 border-t border-default pt-4">
        <p class="text-xs uppercase tracking-wider text-dimmed">
          {{ t("legal.contents") }}
        </p>

        <nav class="space-y-1">
          <a
            v-for="entry in entries"
            :key="entry.key"
            :href="`#${entry.id}`"
            class="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted transition-colors hover:bg-muted/60 hover:text-highlighted"
          >
            <span class="text-xs tabular-nums text-dimmed">
              {{ entry.number }}
            </span>

            <span class="truncate">
              {{ entry.shortTitle }}
            </span>
          </a>
        </nav>
      </div>
    </aside>

    <article class="surface divide-y divide-default overflow-hidden">
      <section
        v-for="entry in entries"
        :id="entry.id"
        :key="entry.key"
        class="scroll-mt-24 space-y-2.5 p-6 sm:p-8"
      >
        <h2 class="text-lg font-semibold text-highlighted">
          {{ entry.title }}
        </h2>

        <p class="leading-relaxed text-muted">
          {{ entry.body }}
        </p>
      </section>
    </article>
  </div>
</template>
