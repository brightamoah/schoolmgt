<script lang="ts" setup>
const { namespace, sections } = defineProps<{
  namespace: "privacy" | "terms";
  sections: readonly string[];
}>();

const { t } = useI18n();

const entries = computed(() =>
  sections.map((key, index) => ({
    key,
    title: `${index + 1}. ${t(`${namespace}.sections.${key}.title`)}`,
    body: t(`${namespace}.sections.${key}.body`),
  })),
);
</script>

<template>
  <article class="space-y-10">
    <p class="font-mono text-xs text-muted">
      {{ t("legal.updated", { date: t(`${namespace}.updated`) }) }}
    </p>

    <section
      v-for="entry in entries"
      :key="entry.key"
      class="space-y-3 border-t border-default pt-6"
    >
      <h2 class="text-lg font-semibold text-highlighted">
        {{ entry.title }}
      </h2>

      <p class="leading-relaxed text-muted">
        {{ entry.body }}
      </p>
    </section>
  </article>
</template>
