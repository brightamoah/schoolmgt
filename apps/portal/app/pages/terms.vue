<script lang="ts" setup>
definePageMeta({
  pageTitle: "terms.title",
  pageDescription: "terms.description",
  pageWidth: "lg",
});

const SECTIONS = [
  "acceptance",
  "accounts",
  "acceptableUse",
  "content",
  "availability",
  "changes",
  "contact",
] as const;
</script>

<template>
  <LegalDocument
    namespace="terms"
    :sections="SECTIONS"
  />
</template>
