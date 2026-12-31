<script lang="ts" setup>
import { imageContentTypeSchema, PHOTO_MAX_BYTES } from "@athena/contracts";

/**
 * Chooses a learner's photo. With a `learnerId` it is saved at once; without one (a new learner) the
 * picture waits in `v-model` until the learner exists.
 */
const { learnerId, institutionId, name, version = null } = defineProps<{
  learnerId?: string;
  /** Needed with a `learnerId`. */
  institutionId?: string;
  name: string;
  version?: string | null;
}>();

const emit = defineEmits<{
  changed: [version: string | null];
}>();

const chosen = defineModel<Blob | null>({ default: null });

const { t } = useI18n();
const confirm = useConfirm();
const { run } = useApiAction();
const save = useSaveRequest();
const { online } = useOffline();

const selectedFile = ref<File | null>(null);
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const preview = ref<string | null>(null);

function clearPreview() {
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = null;
}
watch(chosen, (blob) => {
  clearPreview();
  if (blob) preview.value = URL.createObjectURL(blob);
});
onBeforeUnmount(clearPreview);

const hasPhoto = computed<boolean>(() => Boolean(preview.value || version));

async function keep(photo: Blob | null) {
  if (!learnerId) {
    chosen.value = photo;
    return;
  }
  if (!photo) {
    const confirmed = await confirm({
      type: "delete",
      title: t("confirm.photo.title", { name }),
      description: t("confirm.photo.description"),
    });
    if (!confirmed) return;
  }
  if (photo) {
    const saved = await save.run<{ data: { photo_version: string | null } }>(
      `photo:${learnerId}`,
      await photoRequest({ learnerId, institutionId: institutionId!, name }, photo),
    );
    if (saved?.state === "sent" && saved.result) emit("changed", saved.result.data.photo_version);
    // Shown from here until the school has it.
    else if (saved) chosen.value = photo;
    return;
  }
  const result = await run(() => $fetch<{ data: { photo_version: string | null } }>(`/api/learners/${learnerId}/photo`, { method: "DELETE" }));
  if (!result) return;
  chosen.value = null;
  emit("changed", result.data.photo_version);
}

watch(selectedFile, async (file) => {
  if (!file) return;
  errorMessage.value = "";
  pending.value = true;
  try {
    if (!imageContentTypeSchema.safeParse(file.type).success) {
      errorMessage.value = t("apiErrors.PHOTO_TYPE_INVALID");
      return;
    }
    await keep(await prepareImage(file, { maxSize: 512, maxBytes: PHOTO_MAX_BYTES, square: true }));
  }
  catch (error) {
    errorMessage.value = error instanceof Error && error.message === "too_large"
      ? t("apiErrors.PHOTO_TOO_LARGE")
      : t("learners.photo.unreadable");
  }
  finally {
    pending.value = false;
    selectedFile.value = null;
  }
});

async function remove() {
  errorMessage.value = "";
  pending.value = true;
  await keep(null);
  pending.value = false;
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-4">
      <LearnersAvatar
        :learner-id="learnerId ?? ''"
        :name="name"
        :version="version"
        :preview="preview"
        class="size-20 text-2xl"
      />

      <div class="flex flex-wrap items-center gap-2">
        <UFileUpload
          v-model="selectedFile"
          accept="image/png,image/jpeg,image/webp"
          variant="button"
          :preview="false"
          :disabled="pending"
          reset
        >
          <template #default="{ open }">
            <UButton
              :label="hasPhoto ? t('learners.photo.change') : t('learners.photo.add')"
              icon="i-lucide-camera"
              color="neutral"
              variant="outline"
              size="sm"
              :loading="pending"
              @click="open()"
            />
          </template>
        </UFileUpload>

        <UButton
          v-if="hasPhoto && (online || !learnerId)"
          :label="t('learners.photo.remove')"
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          size="sm"
          :disabled="pending"
          @click="remove"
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
