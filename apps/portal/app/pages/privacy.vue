<script lang="ts" setup>
definePageMeta({
  pageTitle: "privacy.title",
  pageDescription: "privacy.description",
  pageWidth: "lg",
});

const SECTIONS = [
  "collect",
  "use",
  "share",
  "retention",
  "rights",
  "cookies",
  "contact",
] as const;
</script>

<template>
  <LegalDocument
    namespace="privacy"
    :sections="SECTIONS"
  />
</template>
