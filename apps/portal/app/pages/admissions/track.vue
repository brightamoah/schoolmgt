<script lang="ts" setup>
import type { TrackedApplication } from "@athena/contracts";
import { useClipboard } from "@vueuse/core";

type Reply = "accepted" | "declined" | "withdrawn";

definePageMeta({
  pageTitle: "applications.track.title",
  pageDescription: "applications.track.description",
  pageWidth: "full",
});

const { t, locale } = useI18n();
const localePath = useLocalePath();
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { show } = useServerToast();
const { copy, copied } = useClipboard({ copiedDuring: 2000 });

const token = ref<string>("");
const application = ref<TrackedApplication | null>(null);
const loading = ref<boolean>(true);
const missingLink = ref<boolean>(false);
const failure = ref<string>("");

const replies = computed<Reply[]>(() =>
  (application.value?.moves ?? []).filter((move): move is Reply =>
    move === "accepted" || move === "declined" || move === "withdrawn"),
);

const offerReplies = computed<Reply[]>(() =>
  replies.value.filter(move => move === "accepted" || move === "declined"),
);

const canWithdraw = computed<boolean>(() => replies.value.includes("withdrawn"));

const detailRows = computed(() => {
  const value = application.value;
  if (!value) return [];
  return [
    {
      key: "reference",
      label: t("applications.reference"),
      value: value.reference,
      tabular: true,
    },
    {
      key: "level",
      label: t("applications.track.programme"),
      value: value.level_name,
      tabular: false,
    },
    {
      key: "intake",
      label: t("applications.form.intake"),
      value: value.intake_name,
      tabular: false,
    },
    {
      key: "submitted",
      label: t("applications.list.received"),
      value: formatDate(value.submitted_at, locale.value),
      tabular: true,
    },
    ...(value.offer_expires_on
      ? [
          {
            key: "expires",
            label: t("applications.decision.expires"),
            value: formatDay(value.offer_expires_on, locale.value),
            tabular: true,
          },
        ]
      : []),
  ];
});

/** The token lives in the URL fragment, which browsers never send to the server. */
async function load() {
  token.value = window.location.hash.slice(1);
  loading.value = true;
  missingLink.value = false;
  failure.value = "";
  application.value = null;
  if (!token.value) {
    missingLink.value = true;
    loading.value = false;
    return;
  }
  try {
    const result = await $fetch<{ data: TrackedApplication }>("/api/admissions/track", {
      method: "POST",
      body: { token: token.value },
    });
    application.value = result.data;
  }
  catch (cause) {
    failure.value = messageFromError(cause, t("applications.track.loadError"));
  }
  finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
  window.addEventListener("hashchange", load);
});
onBeforeUnmount(() => window.removeEventListener("hashchange", load));

async function copyReference() {
  if (!application.value) return;
  await copy(application.value.reference);
  show({
    kind: "success",
    title: t("applications.track.referenceCopied"),
    description: application.value.reference,
  });
}

async function reply(status: Reply) {
  const ok = await confirm({
    type: status === "accepted"
      ? "confirm"
      : status === "withdrawn"
        ? "delete"
        : "warning",
    title: t(`applications.track.${status}.title`),
    description: t(`applications.track.${status}.description`),
    confirmLabel: t(`applications.track.${status}.action`),
  });
  if (!ok) return;
  const result = await run(() => $fetch<{ data: TrackedApplication }>("/api/admissions/respond", {
    method: "POST",
    body: { token: token.value, status },
  }));
  if (result) application.value = result.data;
}
</script>

<template>
  <div>
    <section class="border-b border-default bg-muted/35">
      <UContainer class="max-w-4xl py-3.5 sm:py-4">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <div class="flex min-w-0 items-center gap-2">
            <ULink
              :to="localePath('/admissions')"
              class="inline-flex shrink-0 items-center gap-1.5 transition-colors hover:text-highlighted"
            >
              <UIcon
                name="i-lucide-arrow-left"
                class="size-3.5"
              />

              <span>{{ t("admissions.title") }}</span>
            </ULink>

            <span
              class="text-dimmed"
              aria-hidden="true"
            >
              /
            </span>

            <span class="truncate text-highlighted">
              {{ t("applications.track.title") }}
            </span>
          </div>

          <ULink
            :to="localePath('/help')"
            class="inline-flex shrink-0 items-center gap-1.5 transition-colors hover:text-highlighted"
          >
            <UIcon
              name="i-lucide-circle-help"
              class="size-3.5"
            />

            <span>{{ t("nav.help") }}</span>
          </ULink>
        </div>
      </UContainer>
    </section>

    <UContainer class="max-w-4xl py-6 sm:py-8">
      <div v-auto-animate>
        <div
          v-if="loading"
          key="loading"
          class="space-y-5"
        >
          <div class="surface space-y-6 p-5 sm:p-6">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div class="space-y-2">
                <USkeleton class="h-7 w-52" />

                <USkeleton class="h-4 w-72" />
              </div>

              <div class="flex items-center gap-2">
                <USkeleton class="h-7 w-28" />

                <USkeleton class="h-7 w-24" />
              </div>
            </div>

            <div class="grid gap-4 border-t border-default pt-6 sm:grid-cols-5">
              <USkeleton
                v-for="n in 5"
                :key="n"
                class="h-14 w-full"
              />
            </div>
          </div>

          <div class="grid gap-5 md:grid-cols-2">
            <USkeleton class="h-44 w-full" />

            <USkeleton class="h-44 w-full" />
          </div>
        </div>

        <AppEmpty
          v-else-if="missingLink"
          key="no-link"
          icon="i-lucide-link-2"
          :title="t('applications.track.noLinkTitle')"
          :description="t('applications.track.noLink')"
          :actions="[
            { label: t('applications.public.apply'), to: localePath('/admissions/apply'), trailingIcon: 'i-lucide-arrow-right' },
            { label: t('nav.help'), to: localePath('/help'), color: 'neutral', variant: 'outline' },
          ]"
          class="surface py-14"
        />

        <AppEmpty
          v-else-if="failure"
          key="error"
          icon="i-lucide-circle-alert"
          :title="t('applications.track.loadError')"
          :description="failure"
          :actions="[
            { label: t('common.retry'), icon: 'i-lucide-refresh-cw', onClick: load },
            { label: t('nav.help'), to: localePath('/help'), color: 'neutral', variant: 'outline' },
          ]"
          class="surface py-14"
        />

        <div
          v-else-if="application"
          key="application"
          class="space-y-5"
        >
          <section class="surface overflow-hidden">
            <header class="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
              <div class="min-w-0 space-y-1.5">
                <h1 class="text-xl font-semibold tracking-tight text-highlighted sm:text-2xl">
                  {{ application.learner_name }}
                </h1>

                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  <span class="inline-flex items-center gap-1.5">
                    <UIcon
                      name="i-lucide-graduation-cap"
                      class="size-4 shrink-0 text-dimmed"
                    />

                    <span>{{ application.level_name }}</span>
                  </span>

                  <span class="inline-flex items-center gap-1.5">
                    <UIcon
                      name="i-lucide-calendar"
                      class="size-4 shrink-0 text-dimmed"
                    />

                    <span>{{ application.intake_name }}</span>
                  </span>

                  <span class="inline-flex items-center gap-1.5 tabular-nums">
                    <UIcon
                      name="i-lucide-clock"
                      class="size-4 shrink-0 text-dimmed"
                    />

                    <span>{{ t("applications.track.submittedOn", { date: formatDate(application.submitted_at, locale) }) }}</span>
                  </span>
                </div>
              </div>

              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <UButton
                  :label="application.reference"
                  :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
                  :aria-label="t('applications.track.copyReference')"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  class="tabular-nums"
                  @click="copyReference"
                />

                <UBadge
                  :label="t(`applications.statuses.${application.status}`)"
                  :color="applicationStatusColor[application.status]"
                  variant="subtle"
                  size="lg"
                />
              </div>
            </header>

            <div class="space-y-4 border-t border-default bg-muted/30 px-5 py-4 sm:px-6">
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-start gap-2.5">
                  <UIcon
                    :name="applicationStatusIcon[application.status]"
                    class="mt-0.5 size-4 shrink-0 text-primary"
                  />

                  <div class="space-y-1">
                    <p class="text-sm text-default">
                      {{ t(`applications.track.explain.${application.status}`) }}
                    </p>

                    <p
                      v-if="!application.offer_expired && application.status === 'offered' && application.offer_expires_on"
                      class="inline-flex items-center gap-1.5 text-xs font-medium text-highlighted"
                    >
                      <UIcon
                        name="i-lucide-calendar-clock"
                        class="size-3.5 text-primary"
                      />

                      <span>{{ t("applications.track.answerBy", { date: formatDay(application.offer_expires_on, locale) }) }}</span>
                    </p>
                  </div>
                </div>

                <div
                  v-if="offerReplies.length > 0"
                  class="flex shrink-0 flex-wrap gap-2"
                >
                  <UButton
                    v-for="status in offerReplies"
                    :key="status"
                    :label="t(`applications.track.${status}.action`)"
                    :color="status === 'accepted' ? 'primary' : 'neutral'"
                    :variant="status === 'accepted' ? 'solid' : 'outline'"
                    size="md"
                    :disabled="pending"
                    @click="reply(status)"
                  />
                </div>
              </div>

              <UAlert
                v-if="application.offer_expired"
                color="warning"
                variant="subtle"
                icon="i-lucide-calendar-x"
                :title="t('applications.track.expired')"
              />
            </div>

            <div class="space-y-4 border-t border-default p-5 sm:p-6">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t("applications.timeline.title") }}
              </h2>

              <ApplicationsTimeline
                :status="application.status"
                :submitted-at="application.submitted_at"
                :events="application.events"
              />
            </div>
          </section>

          <section
            v-if="application.decision_note"
            class="surface space-y-2 p-5 sm:p-6"
          >
            <div class="flex items-center gap-2">
              <UIcon
                name="i-lucide-message-square-text"
                class="size-4 shrink-0 text-primary"
              />

              <h2 class="text-sm font-semibold text-highlighted">
                {{ t("applications.track.schoolMessage") }}
              </h2>
            </div>

            <p class="whitespace-pre-line text-sm leading-relaxed text-default">
              {{ application.decision_note }}
            </p>
          </section>

          <div
            class="grid items-start gap-5"
            :class="application.events.length > 0 ? 'md:grid-cols-2' : ''"
          >
            <section class="surface overflow-hidden">
              <h2 class="border-b border-default px-5 py-3.5 text-sm font-semibold text-highlighted">
                {{ t("applications.track.detailsTitle") }}
              </h2>

              <dl class="divide-y divide-default">
                <div
                  v-for="row in detailRows"
                  :key="row.key"
                  class="flex items-center justify-between gap-4 px-5 py-3 text-sm"
                >
                  <dt class="text-muted">
                    {{ row.label }}
                  </dt>

                  <dd
                    class="text-right font-medium text-highlighted"
                    :class="row.tabular ? 'tabular-nums' : ''"
                  >
                    {{ row.value }}
                  </dd>
                </div>
              </dl>
            </section>

            <section
              v-if="application.events.length > 0"
              class="surface space-y-4 p-5"
            >
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t("applications.timeline.updatesTitle") }}
              </h2>

              <ApplicationsActivityTimeline
                :events="application.events"
                audience="family"
              />
            </section>
          </div>

          <footer class="flex flex-wrap items-center justify-between gap-3 pt-1">
            <UButton
              :label="t('admissions.questions')"
              :to="localePath('/help')"
              icon="i-lucide-circle-help"
              color="neutral"
              variant="ghost"
              size="sm"
            />

            <UButton
              v-if="canWithdraw"
              :label="t('applications.track.withdrawn.action')"
              icon="i-lucide-undo-2"
              color="error"
              variant="ghost"
              size="sm"
              :disabled="pending"
              @click="reply('withdrawn')"
            />
          </footer>
        </div>
      </div>
    </UContainer>
  </div>
</template>
