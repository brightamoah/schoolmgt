<script lang="ts" setup>
const name = defineModel<string>("name", { required: true });
const email = defineModel<string>("email", { required: true });
const { t } = useI18n();
</script>

<template>
  <div class="grid gap-5 sm:grid-cols-2">
    <UFormField
      :label="t('common.fullName')"
      name="admin_name"
      required
    >
      <UInput
        v-model="name"
        :placeholder="t('placeholders.fullName')"
        autocomplete="off"
        :minlength="2"
        :maxlength="120"
        required
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="t('common.email')"
      name="admin_email"
      required
    >
      <UInput
        v-model="email"
        :placeholder="t('placeholders.staffEmail')"
        type="email"
        autocomplete="off"
        icon="i-lucide-mail"
        required
        class="w-full"
      />
    </UFormField>
  </div>
</template>
