<script lang="ts" setup>
definePageMeta({
  layout: "auth",
  pageTitle: "auth.acceptInvite.title",
  pageDescription: "auth.acceptInvite.description",
});

const route = useRoute();

const token = computed<string>(() => String(route.query.token ?? ""));
</script>

<template>
  <AuthAcceptInviteForm :token="token" />
</template>
