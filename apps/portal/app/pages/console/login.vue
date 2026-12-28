<script lang="ts" setup>
definePageMeta({
  layout: "console-sign-in",
  middleware: () => {
    if (useOperator().operator.value) return navigateTo(useLocalePath()("/console/requests"));
  },
  pageTitle: "console.login.title",
  pageDescription: "console.login.description",
});
</script>

<template>
  <ConsoleLoginForm />
</template>
