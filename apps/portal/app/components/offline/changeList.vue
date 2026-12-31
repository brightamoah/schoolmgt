<script lang="ts" setup>
import type { KnownChange, LearnerQueued, MarksQueued, RegisterQueued } from "~/composables/useOffline";
import type { PaymentChange } from "~/lib/device/paymentChange";
import type { QueuedChange } from "~/lib/device/queue";

const { t, locale } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { changes, sending, online, send, discard, newPayments } = useOffline();

const resolving = ref<RegisterQueued | MarksQueued | LearnerQueued | null>(null);
const resolverOpen = computed<boolean>({
  get: () => resolving.value !== null,
  set: (open) => {
    if (!open) resolving.value = null;
  },
});

const looks = {
  waiting: { icon: "i-lucide-clock", text: "text-muted" },
  refused: { icon: "i-lucide-circle-alert", text: "text-error" },
  conflict: { icon: "i-lucide-git-compare-arrows", text: "text-warning" },
} as const;

/** Every kind of change that can wait here. */
const known = (change: QueuedChange) => change as KnownChange;

/** Marks of an assessment the school did not accept, or a change behind one that needs a person. */
function held(change: QueuedChange): boolean {
  const records = [
    change.target,
    ...(change.kind === "payment"
      ? [known(change).payload as PaymentChange].map(({ body }) => body.learner_id)
      : []),
  ];
  return changes.value.some(other => other.id !== change.id && other.state !== "waiting" && records.includes(other.target));
}

function name(item: QueuedChange): string {
  const change = known(item);
  if (change.kind === "marks") {
    const { title, class_name, course_name } = change.payload;
    return [title, class_name, course_name].join(" · ");
  }
  if (change.kind === "assessment") {
    const { title, class_name, course_name } = change.payload.assessment;
    return [title, class_name, course_name].join(" · ");
  }
  if (change.kind === "admission") {
    const { learner } = change.payload;
    return [
      learnerFullName(learner),
      learner.current_enrolment?.class_name,
    ].filter(Boolean).join(" · ");
  }
  if (change.kind === "learner") return change.payload.name;
  if (change.kind === "payment") {
    const { payment } = change.payload;
    return [
      payment.learner.name,
      formatMoney(payment.amount_minor, payment.currency, locale.value),
    ].join(" · ");
  }
  const { class_name, date, session } = change.payload;
  return [
    class_name,
    formatDay(date, locale.value),
    ...(session === "daily"
      ? []
      : [
          t(`attendance.sessions.${session}`),
        ]),
  ].join(" · ");
}

function link(item: QueuedChange): string {
  const change = known(item);
  if (change.kind === "assessment") {
    return localePath(change.state === "refused"
      ? unsentAssessmentPath(change.payload.assessment)
      : `/assessment/${change.target}`);
  }
  if (change.kind === "marks") return localePath(`/assessment/${change.payload.assessment_id}`);
  if (change.kind === "admission" || change.kind === "learner") return localePath(`/learners/${change.target}`);
  if (change.kind === "payment") {
    return localePath({
      path: "/fees/receipt",
      query: { learner: change.payload.body.learner_id, payment: change.target },
    });
  }
  const { class_group_id, date, session } = change.payload;
  return localePath({
    path: "/attendance/register",
    query: { class: class_group_id, date, session },
  });
}

/** What goes with it. Money that was received needs a warning of its own. */
function lost(change: QueuedChange): string {
  if (change.kind === "assessment") return t("offline.discard.assessment");
  if (change.kind === "payment") return t("offline.discard.payment");
  if (change.kind !== "admission") return t("offline.discard.description");
  const count = newPayments.value.filter(({ payload }) => payload.body.learner_id === change.target).length;
  return count > 0
    ? t("offline.discard.admissionPaid", { count }, count)
    : t("offline.discard.admission");
}

async function remove(change: QueuedChange) {
  const confirmed = await confirm({
    type: "delete",
    title: t("offline.discard.title"),
    description: lost(change),
    details: [
      {
        label: t(`offline.changes.${known(change).kind}`),
        value: name(change),
      },
    ],
    confirmLabel: t("offline.discard.action"),
  });
  if (confirmed) await discard(change.id);
}
</script>

<template>
  <div class="space-y-4">
    <ul
      v-auto-animate
      class="surface divide-y divide-default rounded-xl"
    >
      <li
        v-for="change in changes"
        :key="change.id"
        class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
      >
        <div class="flex min-w-0 gap-3">
          <UIcon
            :name="looks[change.state].icon"
            class="mt-0.5 size-5 shrink-0"
            :class="[looks[change.state].text]"
          />

          <div class="min-w-0 space-y-0.5">
            <p class="font-medium text-highlighted">
              {{ name(change) }}
              <span class="font-normal text-muted">· {{ t(`offline.changes.${known(change).kind}`) }}</span>
            </p>

            <p class="text-sm text-muted">
              <template v-if="change.state === 'conflict'">
                {{ t(change.kind === "learner" ? "offline.changes.learnerConflict" : "offline.changes.conflict") }}
              </template>

              <template v-else-if="change.problem">
                {{ change.problem.description }}
              </template>

              <template v-else-if="held(change)">
                {{ t("offline.changes.held") }}
              </template>

              <template v-else>
                {{ t("offline.changes.waiting") }}
              </template>
            </p>

            <p class="text-sm text-dimmed">
              {{ t("offline.changes.madeAt", { time: formatDateTime(change.madeAt, locale) }) }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UButton
            v-if="change.state === 'conflict'"
            :label="t('offline.changes.choose')"
            size="sm"
            @click="resolving = change as RegisterQueued | MarksQueued | LearnerQueued"
          />

          <UButton
            v-else
            :label="t(change.state === 'refused' ? 'offline.changes.correct' : 'offline.changes.open')"
            :to="link(change)"
            :color="change.state === 'refused' ? 'primary' : 'neutral'"
            :variant="change.state === 'refused' ? 'solid' : 'outline'"
            size="sm"
          />

          <UButton
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="sm"
            :aria-label="t('offline.discard.action')"
            :disabled="sending"
            @click="remove(change)"
          />
        </div>
      </li>
    </ul>

    <UButton
      v-if="changes.some(change => change.state === 'waiting')"
      :label="t('offline.changes.sendNow')"
      icon="i-lucide-send"
      color="neutral"
      variant="outline"
      :loading="sending"
      :disabled="!online || sending"
      @click="send()"
    />

    <OfflineLearnerConflict
      v-if="resolving?.kind === 'learner'"
      v-model:open="resolverOpen"
      :change="resolving"
    />

    <OfflineConflictDialog
      v-else-if="resolving"
      v-model:open="resolverOpen"
      :change="resolving"
      :name="name(resolving)"
    />
  </div>
</template>
