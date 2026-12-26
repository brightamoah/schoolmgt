<script lang="ts" setup>
import { LOGO_MAX_BYTES, logoContentTypeSchema } from "@athena/contracts";

const { t } = useI18n();
const confirm = useConfirm();
const { showResult } = useServerToast();
const { name: tenantName, logoUrl } = useTenant();

const MAX_DIMENSION = 512;

const selectedFile = ref<File | null>(null);
const processing = ref<boolean>(false);
const errorMessage = ref<string>("");

async function save(request: () => Promise<unknown>) {
  const result = await request();
  await refreshNuxtData("tenant-context");
  showResult(result);
}

watch(selectedFile, async (file) => {
  if (!file) return;
  errorMessage.value = "";

  if (!logoContentTypeSchema.safeParse(file.type).success) {
    errorMessage.value = t("settings.institution.logoInvalidType");
    selectedFile.value = null;
    return;
  }

  processing.value = true;
  try {
    let logo: Blob;
    try {
      logo = await prepareImage(file, { maxSize: MAX_DIMENSION, maxBytes: LOGO_MAX_BYTES });
    }
    catch (error) {
      errorMessage.value = error instanceof Error && error.message === "too_large"
        ? t("settings.institution.logoTooLarge")
        : t("settings.institution.logoReadError");
      return;
    }
    await save(() => $fetch("/api/admin/logo", {
      method: "PUT",
      body: logo,
      headers: { "content-type": logo.type },
    }));
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("settings.institution.saveError"));
  }
  finally {
    processing.value = false;
    selectedFile.value = null;
  }
});

async function removeLogo() {
  const confirmed = await confirm({
    type: "delete",
    title: t("confirm.logo.title"),
    description: t("confirm.logo.description"),
  });
  if (!confirmed) return;
  errorMessage.value = "";
  processing.value = true;
  try {
    await save(() => $fetch("/api/admin/logo", { method: "DELETE" }));
  }
  catch (error) {
    errorMessage.value = messageFromError(error, t("settings.institution.saveError"));
  }
  finally {
    processing.value = false;
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-4">
      <div class="flex h-24 w-56 items-center justify-center overflow-hidden rounded-lg border border-default bg-muted/40">
        <img
          v-if="logoUrl"
          :src="logoUrl"
          :alt="tenantName || t('app.name')"
          class="h-full w-full object-contain"
        >

        <AppLogo
          v-else
          fallback-only
          class="h-12 w-auto"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UFileUpload
          v-model="selectedFile"
          accept="image/png,image/jpeg,image/webp"
          variant="button"
          :preview="false"
          :disabled="processing"
          reset
        >
          <template #default="{ open }">
            <UButton
              :label="logoUrl ? t('settings.institution.logoReplace') : t('settings.institution.logoUpload')"
              icon="i-lucide-upload"
              color="neutral"
              variant="outline"
              size="sm"
              :loading="processing"
              @click="open()"
            />
          </template>
        </UFileUpload>

        <UButton
          v-if="logoUrl"
          :label="t('settings.institution.logoRemove')"
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          size="sm"
          :disabled="processing"
          @click="removeLogo"
        />
      </div>
    </div>

    <div v-auto-animate>
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="errorMessage"
      />
    </div>
  </div>
</template>
