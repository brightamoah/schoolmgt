<script lang="ts" setup>
import type { House } from "@athena/contracts";
import type { BatchField, BatchValue } from "~/utils/batchRows";

const { institutionId, house = null, codes = [] } = defineProps<{
  institutionId: string;
  house?: House | null;
  /** Codes already used. */
  codes?: string[];
}>();

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

const state = reactive<{ code: string; name: string; isActive: boolean }>({ code: "", name: "", isActive: true });

watch(open, (value) => {
  if (!value) return;
  state.code = house?.code ?? "";
  state.name = house?.name ?? "";
  state.isActive = house?.is_active ?? true;
}, { immediate: true });

async function submit() {
  if (!house || !(await confirmSave(house.name))) return;
  const body = { code: state.code, name: state.name, is_active: state.isActive };
  const result = await run(() =>
    $fetch<{ data: House }>(`/api/learners/houses/${house.id}`, { method: "PUT", body }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}

const fields = computed<BatchField[]>(() => [
  {
    key: "name",
    label: t("learners.houses.form.name"),
    placeholder: t("learners.houses.form.nameHint"),
    required: true,
    maxlength: 80,
  },
  {
    key: "code",
    label: t("common.code"),
    placeholder: t("placeholders.houseCode"),
    required: true,
    maxlength: 24,
    width: "8rem",
  },
]);

async function addAll(rows: Record<string, BatchValue>[]) {
  const result = await run(() => $fetch<{ data: House[] }>("/api/learners/houses", {
    method: "POST",
    body: {
      institution_id: institutionId,
      items: rows.map(row => ({
        code: row["code"],
        name: row["name"],
      })),
    },
  }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}
</script>

<template>
  <FormBatchModal
    v-if="!house"
    v-model:open="open"
    :title="t('learners.houses.add')"
    :draft="`houses:${institutionId}`"
    :fields="fields"
    :taken="codes"
    :pending="pending"
    @save="addAll"
  />

  <UModal
    v-else
    v-model:open="open"
    :title="t('learners.houses.edit')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-4"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <UFormField
            :label="t('learners.houses.form.name')"
            required
          >
            <UInput
              v-model="state.name"
              :maxlength="80"
              :placeholder="t('learners.houses.form.nameHint')"
              required
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('common.code')"
            required
          >
            <UInput
              v-model="state.code"
              :placeholder="t('placeholders.houseCode')"
              :maxlength="24"
              required
              class="w-full uppercase"
            />
          </UFormField>
        </div>

        <USwitch
          v-if="house"
          v-model="state.isActive"
          :label="t('learners.houses.form.active')"
          :description="t('learners.houses.form.activeHelp')"
        />

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
