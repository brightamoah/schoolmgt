<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  pageTitle: "auth.verify.title",
});

const route = useRoute();

const token = computed<string>(() => String(route.query.token ?? ""));
</script>

<template>
  <AuthVerifyEmailPanel :token="token" />
</template>
