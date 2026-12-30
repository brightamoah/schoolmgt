<script lang="ts" setup>
import type { StaffOption } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

const { institutionId, staff, known } = defineProps<{
  institutionId: string;
  staff: StaffOption[];
  /** People who are already teachers. */
  known: ReadonlySet<string>;
}>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const localePath = useLocalePath();
const { run, pending } = useApiAction();

const others = computed<StaffOption[]>(() => staff.filter(person => !known.has(person.user_id)));
const chosen = ref<string[]>([]);
watch(open, (value) => {
  if (value) chosen.value = others.value.filter(person => person.role === "teacher").map(person => person.user_id);
}, { immediate: true });

const items = computed<SelectMenuItem[]>(() => others.value.map(person => ({
  label: person.name,
  value: person.user_id,
  avatar: personAvatar(person.user_id, person.name),
  description: t(`roles.${person.role}`),
})));

async function submit() {
  const result = await run(() => $fetch("/api/academics/teachers", {
    method: "POST",
    body: { institution_id: institutionId, user_ids: chosen.value },
  }));
  if (!result) return;
  emit("saved");
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('academics.teachers.addForm.title')"
    :description="t('academics.teachers.addForm.description')"
  >
    <template #body>
      <AppEmpty
        v-if="others.length === 0"
        icon="i-lucide-users-round"
        :title="t('academics.teachers.addForm.none')"
        :actions="[{ label: t('academics.teachers.addForm.invite'), to: localePath('/people'), icon: 'i-lucide-user-plus' }]"
      />

      <UForm
        v-else
        :state="{ chosen }"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('academics.teachers.addForm.people')"
          required
        >
          <USelectMenu
            v-model="chosen"
            :items="items"
            value-key="value"
            multiple
            virtualize
            :placeholder="t('placeholders.staffMany')"
            class="w-full"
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
            :label="t('academics.teachers.addForm.submit', { count: chosen.length }, chosen.length)"
            :disabled="chosen.length === 0"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
