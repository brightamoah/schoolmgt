<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  middleware: "guest",
  pageTitle: "auth.forgot.title",
  pageDescription: "auth.forgot.description",
});
</script>

<template>
  <AuthForgotPasswordForm />
</template>
