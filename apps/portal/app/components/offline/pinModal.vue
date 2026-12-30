<script lang="ts" setup>
import { PIN_LENGTH } from "~/lib/device/vault";

const open = defineModel<boolean>("open", { required: true });

const { t } = useI18n();
const { changePin } = useOffline();
const { show } = useServerToast();

const pin = ref<number[]>([]);
const repeated = ref<number[]>([]);
const saving = ref<boolean>(false);
const errorMessage = ref<string>("");

watch(open, () => {
  pin.value = [];
  repeated.value = [];
  errorMessage.value = "";
}, { immediate: true });

const complete = computed<boolean>(() => pin.value.join("").length === PIN_LENGTH && repeated.value.join("").length === PIN_LENGTH);

/** 111111 and 123456 are what people try first. */
function easy(digits: number[]): boolean {
  const steps = new Set(digits.slice(1).map((digit, index) => digit - digits[index]!));
  return steps.size === 1 && [-1, 0, 1].includes([...steps][0]!);
}

async function save() {
  if (!complete.value) return;
  if (pin.value.join("") !== repeated.value.join("")) {
    errorMessage.value = t("offline.pin.different");
    return;
  }
  if (easy(pin.value)) {
    errorMessage.value = t("offline.pin.easy");
    return;
  }
  saving.value = true;
  try {
    if (!await changePin(pin.value.join(""))) {
      errorMessage.value = t("offline.pin.notOpen");
      return;
    }
    open.value = false;
    show({
      kind: "success",
      title: t("offline.pin.savedTitle"),
      description: t("offline.pin.savedDescription"),
    });
  }
  finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('offline.pin.title')"
    :description="t('offline.pin.description')"
  >
    <template #body>
      <UForm
        :state="{ pin, repeated }"
        class="space-y-5"
        @submit="save"
      >
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />

        <UFormField
          :label="t('offline.pin.new')"
          name="pin"
          required
        >
          <UPinInput
            v-model="pin"
            type="number"
            mask
            :length="PIN_LENGTH"
            size="lg"
            autofocus
          />
        </UFormField>

        <UFormField
          :label="t('offline.pin.repeat')"
          name="repeated"
          required
        >
          <UPinInput
            v-model="repeated"
            type="number"
            mask
            :length="PIN_LENGTH"
            size="lg"
          />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('offline.pin.save')"
            :loading="saving"
            :disabled="!complete"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
