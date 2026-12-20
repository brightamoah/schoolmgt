<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  pageTitle: "auth.reset.title",
});

const route = useRoute();

const token = computed<string>(() => String(route.query.token ?? ""));
</script>

<template>
  <AuthResetPasswordForm :token="token" />
</template>
