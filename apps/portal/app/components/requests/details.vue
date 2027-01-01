<script lang="ts" setup>
import type { Institution, StaffRequest } from "@athena/contracts";

const { request, institution } = defineProps<{ request: StaffRequest; institution: Institution }>();
const emit = defineEmits<{ changed: [request: StaffRequest] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { online } = useOffline();
const money = useMoney(() => institution.currency);

const comment = ref<string>("");
watch(() => request.id, () => {
  comment.value = "";
});

const stepIcon = {
  waiting: { name: "i-lucide-circle-dashed", class: "text-dimmed" },
  open: { name: "i-lucide-clock", class: "text-info" },
  approved: { name: "i-lucide-circle-check", class: "text-success" },
  declined: { name: "i-lucide-circle-x", class: "text-error" },
} as const;

async function decide(approve: boolean) {
  const confirmed = await confirm({
    type: approve
      ? "confirm"
      : "warning",
    title: t(`requests.${approve
      ? "approve"
      : "decline"}.title`, { title: request.title }),
    description: t(`requests.${approve
      ? "approve"
      : "decline"}.description`, { name: request.requester_name }),
    details: request.amount_minor === null
      ? undefined
      : [
          {
            label: t("requests.columns.amount"),
            value: money(request.amount_minor),
          },
        ],
    confirmLabel: t(`requests.${approve
      ? "approve"
      : "decline"}.action`),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch<{ data: StaffRequest }>(`/api/requests/${request.id}/decide`, {
    method: "POST",
    body: { approve, comment: comment.value.trim() || null },
  }));
  if (!result) return;
  comment.value = "";
  emit("changed", result.data);
}

async function withdraw() {
  const confirmed = await confirm({
    type: "delete",
    title: t("requests.withdraw.title", { title: request.title }),
    description: t("requests.withdraw.description"),
    confirmLabel: t("requests.withdraw.action"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch<{ data: StaffRequest }>(`/api/requests/${request.id}/withdraw`, { method: "POST" }));
  if (result) emit("changed", result.data);
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="request.title"
    :description="[request.type_name, request.requester_name, formatDate(request.created_at, locale)].join(' · ')"
    :ui="{ content: 'max-w-lg' }"
  >
    <template #body>
      <div class="space-y-8">
        <div class="flex flex-wrap items-center gap-3">
          <UBadge
            :label="t(`requests.statuses.${request.status}`)"
            :color="requestStatusColor[request.status]"
            variant="subtle"
          />

          <span
            v-if="request.amount_minor !== null"
            class="text-lg font-semibold tabular-nums text-highlighted"
          >
            {{ money(request.amount_minor) }}
          </span>
        </div>

        <p
          v-if="request.details"
          class="whitespace-pre-line break-words text-sm text-default"
        >
          {{ request.details }}
        </p>

        <section class="space-y-4">
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("requests.steps") }}
          </h3>

          <ol class="space-y-5">
            <li
              v-for="step in request.steps"
              :key="step.sequence"
              class="flex gap-3"
            >
              <UIcon
                :name="stepIcon[step.status].name"
                class="mt-0.5 size-5 shrink-0"
                :class="stepIcon[step.status].class"
              />

              <div class="min-w-0 space-y-0.5">
                <p class="font-medium text-highlighted">
                  {{ stepName(step, t) }}
                </p>

                <p class="text-sm text-muted">
                  {{ step.decided_at
                    ? t(`requests.decided.${step.status}`, { name: step.decided_by ?? "", date: formatDateTime(step.decided_at, locale) })
                    : step.approvers.join(", ") }}
                </p>

                <p
                  v-if="step.comment"
                  class="whitespace-pre-line break-words text-sm text-default"
                >
                  {{ step.comment }}
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section
          v-if="request.can_decide"
          class="space-y-4 border-t border-default pt-6"
        >
          <UFormField
            :label="t('requests.fields.comment')"
            :help="t('requests.commentHelp')"
          >
            <UTextarea
              v-model="comment"
              :placeholder="t('placeholders.requestComment')"
              :maxlength="500"
              :rows="3"
              autoresize
              class="w-full"
            />
          </UFormField>

          <p
            v-if="!online"
            class="text-sm text-muted"
          >
            {{ t("requests.decideOnline") }}
          </p>

          <div class="flex flex-wrap gap-2">
            <UButton
              :label="t('requests.approve.action')"
              icon="i-lucide-check"
              :loading="pending"
              :disabled="!online"
              @click="decide(true)"
            />

            <UButton
              :label="t('requests.decline.action')"
              icon="i-lucide-x"
              color="error"
              variant="outline"
              :loading="pending"
              :disabled="!online || !comment.trim()"
              @click="decide(false)"
            />
          </div>
        </section>

        <UButton
          v-if="request.can_withdraw"
          :label="t('requests.withdraw.action')"
          icon="i-lucide-undo-2"
          color="error"
          variant="outline"
          :loading="pending"
          :disabled="!online"
          @click="withdraw"
        />
      </div>
    </template>
  </USlideover>
</template>
