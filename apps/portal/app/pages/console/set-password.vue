<script lang="ts" setup>
definePageMeta({
  layout: "console-sign-in",
  pageTitle: "console.setPassword.title",
  pageDescription: "console.setPassword.description",
});

const route = useRoute();
const token = computed<string>(() => String(route.query.token ?? ""));
</script>

<template>
  <AuthResetPasswordForm
    :token="token"
    console
  />
</template>
