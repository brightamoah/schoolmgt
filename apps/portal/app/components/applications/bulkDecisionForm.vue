<script lang="ts" setup>
import type { ApplicationSummary, DecideApplicationInput, Institution } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { applicationMoves, localDate } from "@athena/contracts";

/** The same decision for several applications. Those it does not fit are left out. */
const { applications, institution } = defineProps<{
  applications: ApplicationSummary[];
  institution: Institution;
}>();

const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

type Decision = DecideApplicationInput["status"];
const DECISIONS = [
  "offered",
  "waitlisted",
  "under_review",
  "rejected",
] as const satisfies readonly Decision[];

const { t } = useI18n();
const bulk = useBulkRun<ApplicationSummary>(item => `${item.first_name} ${item.last_name}`);
const today = computed<string>(() => localDate(institution.timezone));

type State = { status: Decision; message: string; expiresOn: string };
const defaults = (): State => ({ status: "offered", message: "", expiresOn: "" });
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  bulk.reset();
});

const items = computed<SelectMenuItem[]>(() => DECISIONS.map(value => ({
  label: t(`applications.decision.actions.${value}`),
  value,
})));
const fitting = computed<ApplicationSummary[]>(() =>
  applications.filter(item => applicationMoves(item.status, "staff").includes(state.status)));
const leftOut = computed<number>(() => applications.length - fitting.value.length);

async function submit() {
  await bulk.start(fitting.value, item => $fetch(`/api/applications/${item.id}/decide`, {
    method: "POST",
    body: {
      institution_id: institution.id,
      status: state.status,
      message: state.message,
      note: "",
      offer_expires_on: state.status === "offered" && state.expiresOn
        ? state.expiresOn
        : null,
      override_seats: false,
    } satisfies DecideApplicationInput,
  }));
  emit("saved");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('applications.bulk.title')"
    :description="t('applications.bulk.description')"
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
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          :label="t('applications.bulk.decision')"
          :description="leftOut > 0 ? t('applications.bulk.leftOut', { count: leftOut }, leftOut) : undefined"
          name="status"
          required
        >
          <USelectMenu
            v-model="state.status"
            :items="items"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="state.status === 'offered'"
          :label="t('applications.decision.expires')"
          name="expiresOn"
        >
          <FormDatePicker
            v-model="state.expiresOn"
            :min="today"
            clearable
            :aria-label="t('applications.decision.expires')"
          />
        </UFormField>

        <UFormField
          :label="t('applications.decision.message')"
          :description="t('applications.decision.messageHint')"
          name="message"
        >
          <UTextarea
            v-model="state.message"
            :placeholder="t('placeholders.decisionMessage')"
            :maxlength="1000"
            :rows="3"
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
            :label="t('applications.bulk.submit', { count: fitting.length }, fitting.length)"
            :color="state.status === 'rejected' ? 'error' : 'primary'"
            :disabled="fitting.length === 0"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
