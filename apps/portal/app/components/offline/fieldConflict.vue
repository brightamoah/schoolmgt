<script lang="ts" setup>
/** The same details changed twice, differently: a person says which value is right. */
const { title, description, rows, save } = defineProps<{
  title: string;
  description: string;
  rows: { field: string; label: string; mine: string; theirs: string }[];
  /** Goes on with the details where this person's own value is right. */
  save: (mine: Set<string>) => Promise<void>;
}>();
const open = defineModel<boolean>("open", { required: true });

const { t } = useI18n();

const choices = ref<Record<string, "mine" | "theirs">>({});
const saving = ref<boolean>(false);
const failed = ref<boolean>(false);
const complete = computed<boolean>(() => rows.every(row => choices.value[row.field]));

async function submit() {
  if (!complete.value) return;
  saving.value = true;
  failed.value = false;
  try {
    await save(new Set(rows.map(row => row.field).filter(field => choices.value[field] === "mine")));
    open.value = false;
  }
  catch {
    failed.value = true;
  }
  finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="choices"
        class="space-y-6"
        @submit="submit"
      >
        <UAlert
          v-if="failed"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('offline.conflict.failed')"
        />

        <UFormField
          v-for="row in rows"
          :key="row.field"
          :label="row.label"
          required
        >
          <URadioGroup
            :model-value="choices[row.field]"
            :items="[
              { value: 'mine', label: t('offline.learnerConflict.mine'), description: row.mine },
              { value: 'theirs', label: t('offline.learnerConflict.theirs'), description: row.theirs },
            ]"
            variant="card"
            orientation="horizontal"
            :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2', description: 'break-words' }"
            @update:model-value="choices[row.field] = $event as 'mine' | 'theirs'"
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
            :label="t('offline.conflict.action')"
            :loading="saving"
            :disabled="!complete"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
