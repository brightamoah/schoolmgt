<script lang="ts" setup>
/** The recovery codes, the one time they can be read. */
const { codes } = defineProps<{ codes: string[] }>();
const emit = defineEmits<{ done: [] }>();

const { t } = useI18n();
const { show } = useServerToast();
const { name } = useTenant();

const kept = ref<boolean>(false);

async function copy() {
  try {
    await navigator.clipboard.writeText(codes.join("\n"));
    show({
      kind: "success",
      title: t("account.twoFactor.codes.copied"),
      description: t("account.twoFactor.codes.copiedDescription"),
    });
  }
  catch {
    // Some browsers refuse the clipboard; the codes are on screen and can be downloaded.
    show({
      kind: "failed",
      title: t("account.twoFactor.codes.copyFailed"),
      description: t("account.twoFactor.codes.copyFailedDescription"),
    });
  }
}
function download() {
  downloadText([name.value ?? "", "", ...codes].join("\r\n"), "recovery-codes.txt", "text/plain;charset=utf-8");
}
</script>

<template>
  <div class="space-y-5">
    <UAlert
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="t('account.twoFactor.codes.title')"
      :description="t('account.twoFactor.codes.description')"
    />

    <ul class="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-default p-4 font-mono text-sm text-highlighted">
      <li
        v-for="code in codes"
        :key="code"
      >
        {{ code }}
      </li>
    </ul>

    <div class="flex flex-wrap gap-2">
      <UButton
        :label="t('account.twoFactor.codes.copy')"
        icon="i-lucide-copy"
        color="neutral"
        variant="outline"
        @click="copy"
      />

      <UButton
        :label="t('account.twoFactor.codes.download')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        @click="download"
      />
    </div>

    <UCheckbox
      v-model="kept"
      :label="t('account.twoFactor.codes.kept')"
    />

    <div class="flex justify-end">
      <UButton
        :label="t('account.twoFactor.codes.done')"
        :disabled="!kept"
        @click="emit('done')"
      />
    </div>
  </div>
</template>
