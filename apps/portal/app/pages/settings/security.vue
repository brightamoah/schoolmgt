<script lang="ts" setup>
const sessionList = useTemplateRef<{ refresh: () => Promise<void> }>("sessionList");
</script>

<template>
  <div class="space-y-12">
    <AccountChangePasswordForm @changed="sessionList?.refresh()" />

    <AccountTwoFactor />

    <SettingsSessionList ref="sessionList" />
  </div>
</template>
