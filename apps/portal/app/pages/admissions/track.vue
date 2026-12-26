<script lang="ts" setup>
import type { TrackedApplication } from "@athena/contracts";

type Reply = "accepted" | "declined" | "withdrawn";

definePageMeta({
  pageTitle: "applications.track.title",
  pageDescription: "applications.track.description",
  pageWidth: "md",
});

const { t, locale } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();

const token = ref<string>("");
const application = ref<TrackedApplication | null>(null);
const loading = ref<boolean>(true);
const failure = ref<string>("");

const replies = computed<Reply[]>(() =>
  (application.value?.moves ?? []).filter((move): move is Reply =>
    move === "accepted" || move === "declined" || move === "withdrawn"));

/** The token lives in the URL fragment, which browsers never send to the server. */
async function load() {
  token.value = window.location.hash.slice(1);
  loading.value = true;
  failure.value = "";
  application.value = null;
  if (!token.value) {
    failure.value = t("applications.track.noLink");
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

async function reply(status: Reply) {
  const ok = await confirm({
    type: status === "accepted"
      ? "confirm"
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
  <div v-auto-animate>
    <SettingsSkeleton
      v-if="loading"
      key="loading"
      :rows="3"
    />

    <UAlert
      v-else-if="failure"
      key="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="failure"
    />

    <section
      v-else-if="application"
      key="application"
      class="surface space-y-6 p-6 sm:p-8"
    >
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="type-section text-highlighted">
            {{ application.learner_name }}
          </h2>

          <p class="text-sm text-muted">
            {{ application.intake_name }} · {{ application.level_name }}
          </p>
        </div>

        <UBadge
          :label="t(`applications.statuses.${application.status}`)"
          :color="applicationStatusColor[application.status]"
          variant="subtle"
          size="lg"
        />
      </header>

      <p class="text-default">
        {{ t(`applications.track.explain.${application.status}`) }}
      </p>

      <UAlert
        v-if="application.offer_expired"
        color="warning"
        variant="subtle"
        icon="i-lucide-calendar-x"
        :title="t('applications.track.expired')"
      />

      <p
        v-else-if="application.status === 'offered' && application.offer_expires_on"
        class="text-sm font-medium text-highlighted"
      >
        {{ t("applications.track.answerBy", { date: formatDay(application.offer_expires_on, locale) }) }}
      </p>

      <p
        v-if="application.decision_note"
        class="whitespace-pre-line border-s-2 border-primary ps-4 text-sm text-default"
      >
        {{ application.decision_note }}
      </p>

      <p class="text-sm text-muted">
        {{ t("applications.reference") }}: {{ application.reference }}
      </p>

      <div
        v-if="replies.length > 0"
        class="flex flex-wrap gap-2 border-t border-default pt-5"
      >
        <UButton
          v-for="status in replies"
          :key="status"
          :label="t(`applications.track.${status}.action`)"
          :color="status === 'accepted' ? 'primary' : 'neutral'"
          :variant="status === 'accepted' ? 'solid' : 'outline'"
          :disabled="pending"
          @click="reply(status)"
        />
      </div>
    </section>
  </div>
</template>
