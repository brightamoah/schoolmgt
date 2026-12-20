<script lang="ts" setup>
definePageMeta({
  middleware: "auth",
  pageTitle: "account.password.title",
  pageDescription: "account.password.description",
});
</script>

<template>
  <AccountChangePasswordForm />
</template>
