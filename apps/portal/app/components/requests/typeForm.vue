<script lang="ts" setup>
import type { ApproverKind, Institution, RequestSetup, RequestType, RequestTypeStep } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { approverKindSchema, requestTypeInputSchema, staffRoles } from "@athena/contracts";

const { institution, choices, type = null } = defineProps<{
  institution: Institution;
  choices: NonNullable<RequestSetup["choices"]>;
  type?: RequestType | null;
}>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const MOST_STEPS = 6;
const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

interface StepState {
  key: number;
  approver: ApproverKind;
  /** The chosen position, role or person; built-in roles start with `system:`. */
  choice: string | undefined;
  /** In the smallest unit of the currency; null asks this step always. */
  from: number | null;
}
interface State { name: string; description: string; asksAmount: boolean; active: boolean; steps: StepState[] }

let lastKey = 0;
function blank(): StepState {
  return {
    key: ++lastKey,
    approver: "manager",
    choice: undefined,
    from: null,
  };
}
function defaults(): State {
  return {
    name: type?.name ?? "",
    description: type?.description ?? "",
    asksAmount: type?.asks_amount ?? false,
    active: type?.active ?? true,
    steps: type?.steps.map(step => ({
      key: ++lastKey,
      approver: step.approver,
      choice: step.position_id ?? step.role_id ?? step.user_id ?? (step.system_role
        ? `system:${step.system_role}`
        : undefined),
      from: step.min_amount_minor,
    })) ?? [
      blank(),
    ],
  };
}
const state = reactive<State>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
}, { immediate: true });

const kindItems = computed<SelectMenuItem[]>(() => approverKindSchema.options.map(value => ({
  value,
  label: t(`requests.approvers.${value}`),
})));
const choiceItems = computed<Record<Exclude<ApproverKind, "manager">, SelectMenuItem[]>>(() => ({
  position: choices.positions.map(item => ({ label: item.title, value: item.id })),
  role: [
    ...choices.roles.map(item => ({ label: item.name, value: item.id })),
    ...staffRoles.filter(role => role !== "staff").map(role => ({
      label: t(`roles.${role}`),
      value: `system:${role}`,
    })),
  ],
  person: choices.people.map(item => ({
    label: item.name,
    value: item.id,
    avatar: personAvatar(item.id, item.name),
  })),
}));

function move(from: number, to: number) {
  const [step] = state.steps.splice(from, 1);
  if (step) state.steps.splice(to, 0, step);
}
function toStep(step: StepState): RequestTypeStep {
  const choice = step.choice ?? null;
  const system = choice?.startsWith("system:")
    ? choice.slice("system:".length) as RequestTypeStep["system_role"]
    : null;
  return {
    approver: step.approver,
    position_id: step.approver === "position"
      ? choice
      : null,
    role_id: step.approver === "role" && !system
      ? choice
      : null,
    system_role: step.approver === "role"
      ? system
      : null,
    user_id: step.approver === "person"
      ? choice
      : null,
    min_amount_minor: (state.asksAmount && step.from) || null,
  };
}
const body = computed(() => ({
  institution_id: institution.id,
  name: state.name,
  description: state.description || null,
  asks_amount: state.asksAmount,
  active: state.active,
  steps: state.steps.map(toStep),
}));
const ready = computed<boolean>(() => requestTypeInputSchema.safeParse(body.value).success);
/** Said in words, because the button alone would not explain it. */
const everyStepByAmount = computed<boolean>(() => state.asksAmount && state.steps.length > 0 && state.steps.every(step => step.from));

async function submit() {
  if (type && !(await confirmSave(type.name))) return;
  const result = await run(() => $fetch(type
    ? `/api/requests/types/${type.id}`
    : "/api/requests/types", {
    method: type
      ? "PUT"
      : "POST",
    body: body.value,
  }));
  if (!result) return;
  open.value = false;
  emit("saved");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="type ? t('requests.types.edit') : t('requests.types.add')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-6"
        @submit="submit"
      >
        <UFormField
          :label="t('common.name')"
          required
        >
          <UInput
            v-model="state.name"
            :placeholder="t('placeholders.requestType')"
            :maxlength="80"
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t('requests.types.description')">
          <UInput
            v-model="state.description"
            :placeholder="t('placeholders.requestTypeDescription')"
            :maxlength="300"
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <USwitch
            v-model="state.asksAmount"
            :label="t('requests.types.asksAmount')"
            :description="t('requests.types.asksAmountHelp')"
          />

          <USwitch
            v-model="state.active"
            :label="t('requests.types.active')"
            :description="t('requests.types.activeHelp')"
          />
        </div>

        <section class="space-y-4">
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("requests.steps") }}
            </h3>

            <p class="text-sm text-muted">
              {{ t("requests.types.stepsHelp") }}
            </p>
          </div>

          <FormSortableList
            as="ol"
            class="space-y-3"
            @move="move"
          >
            <li
              v-for="(step, index) in state.steps"
              :key="step.key"
              data-sortable
              class="flex items-start gap-2 rounded-lg border border-default bg-default p-3"
            >
              <FormDragHandle
                :index="index"
                :count="state.steps.length"
                @move="move"
              />

              <div class="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                <USelectMenu
                  v-model="step.approver"
                  :items="kindItems"
                  value-key="value"
                  :search-input="false"
                  :aria-label="t('requests.types.decidedBy', { number: index + 1 })"
                  class="w-full"
                  @update:model-value="step.choice = undefined"
                />

                <USelectMenu
                  v-if="step.approver !== 'manager'"
                  v-model="step.choice"
                  :items="choiceItems[step.approver]"
                  value-key="value"
                  :avatar="step.approver === 'person' ? chosenAvatar(choiceItems.person, step.choice) : undefined"
                  :placeholder="t('placeholders.choose')"
                  :aria-label="t(`requests.approvers.${step.approver}`)"
                  class="w-full"
                />

                <UFormField
                  v-if="state.asksAmount"
                  :label="t('requests.types.from')"
                  class="sm:col-span-2"
                >
                  <FormMoneyInput
                    v-model="step.from"
                    :currency="institution.currency"
                    class="w-full sm:w-56"
                  />
                </UFormField>
              </div>

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="sm"
                :disabled="state.steps.length === 1"
                :aria-label="t('requests.types.removeStep', { number: index + 1 })"
                @click="state.steps.splice(index, 1)"
              />
            </li>
          </FormSortableList>

          <p
            v-if="everyStepByAmount"
            class="text-sm text-warning"
          >
            {{ t("requests.types.oneForAll") }}
          </p>

          <UButton
            v-if="state.steps.length < MOST_STEPS"
            :label="t('requests.types.addStep')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            size="sm"
            @click="state.steps.push(blank())"
          />
        </section>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="type ? t('common.save') : t('common.add')"
            :loading="pending"
            :disabled="!ready"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
