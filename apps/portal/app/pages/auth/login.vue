<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  middleware: "guest",
  pageTitle: "auth.login.title",
  pageDescription: "auth.login.description",
  pageTransition: { name: "auth-swap", mode: "out-in" },
});
</script>

<template>
  <AuthLoginForm />
</template>
