<script lang="ts" setup>
import type { ClassGroup, Institution } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

/** Publishes the results of several classes for one term. */
const { institution, classes, periodId } = defineProps<{
  institution: Institution;
  classes: ClassGroup[];
  periodId: string;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const terms = useAcademicTerms();
const bulk = useBulkRun<ClassGroup>(item => item.name);
const chosen = ref<string[]>([]);
watch(open, (value) => {
  if (!value) return;
  chosen.value = classes.map(item => item.id);
  bulk.reset();
});
const items = computed<SelectMenuItem[]>(() => classes.map(item => ({ label: item.name, value: item.id })));

async function submit() {
  await bulk.start(classes.filter(item => chosen.value.includes(item.id)), item => $fetch("/api/assessment/results/publish", {
    method: "POST",
    body: { institution_id: institution.id, class_group_id: item.id, academic_period_id: periodId },
  }));
  emit("saved");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('assessment.bulkPublish.title')"
    :description="t('assessment.bulkPublish.description')"
    :dismissible="!bulk.running.value"
    :close="!bulk.running.value"
  >
    <template #body>
      <AppBulkProgress
        v-if="bulk.started.value"
        :done="bulk.done.value"
        :total="bulk.total.value"
        :running="bulk.running.value"
        :failures="bulk.failures.value"
        @stop="bulk.stop()"
        @close="open = false"
      />

      <UForm
        v-else
        :state="{ chosen }"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="terms.classes"
          name="chosen"
          required
        >
          <USelectMenu
            v-model="chosen"
            :items="items"
            value-key="value"
            multiple
            :placeholder="t('placeholders.choose')"
            class="w-full"
          />
        </UFormField>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('assessment.bulkPublish.submit', { count: chosen.length }, chosen.length)"
            icon="i-lucide-send"
            :disabled="chosen.length === 0"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
