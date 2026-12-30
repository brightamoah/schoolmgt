<script lang="ts" setup>
import type { KnownChange, MarksQueued, RegisterQueued } from "~/composables/useOffline";
import type { QueuedChange } from "~/lib/device/queue";

const { t, locale } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { changes, sending, online, send, discard } = useOffline();

const resolving = ref<RegisterQueued | MarksQueued | null>(null);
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
  return changes.value.some(other => other.id !== change.id && other.state !== "waiting" && other.target === change.target);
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
  const { class_group_id, date, session } = change.payload;
  return localePath({
    path: "/attendance/register",
    query: { class: class_group_id, date, session },
  });
}

async function remove(change: QueuedChange) {
  const confirmed = await confirm({
    type: "delete",
    title: t("offline.discard.title"),
    description: t(change.kind === "assessment"
      ? "offline.discard.assessment"
      : "offline.discard.description"),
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
                {{ t("offline.changes.conflict") }}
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
            @click="resolving = change as RegisterQueued | MarksQueued"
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

    <OfflineConflictDialog
      v-if="resolving"
      v-model:open="resolverOpen"
      :change="resolving"
      :name="name(resolving)"
    />
  </div>
</template>
