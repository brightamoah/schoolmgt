<script lang="ts" setup>
import type { Application, DecideApplicationInput, Institution } from "@athena/contracts";
import { applicationMoves } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

definePageMeta({
  pageHeading: false,
});

type Decision = DecideApplicationInput["status"];

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { can } = usePermissions();

const id = computed<string>(() => String(route.params.id));
const decisionOpen = ref<boolean>(false);
const enrolOpen = ref<boolean>(false);
const decision = ref<Decision>("under_review");

const { data, status, error, refresh } = useFetch<{ data: Application }>(() => `/api/applications/${id.value}`, {
  method: "GET",
  key: () => `application-${id.value}`,
  query: { institution_id: institution.id },
  lazy: true,
});
const application = computed<Application | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const canManage = computed<boolean>(() => can("admissions.manage"));
const moves = computed<Decision[]>(() => application.value && canManage.value
  ? applicationMoves(application.value.status, "staff").filter((move): move is Decision =>
      move !== "submitted" && move !== "enrolled")
  : []);
const isMain = (move: Decision) => move === "offered" || move === "accepted";
const isDanger = (move: Decision) => move === "rejected" || move === "withdrawn";

const sections = computed(() => {
  const value = application.value;
  if (!value) return [];
  return [
    {
      key: "child",
      rows: [
        [
          t("learners.form.dateOfBirth"),
          formatDay(value.date_of_birth, locale.value),
        ],
        [
          t("learners.form.sex"),
          value.sex && t(`learners.sex.${value.sex}`),
        ],
        [
          t("applications.form.residency"),
          t(`applications.form.${value.residency}`),
        ],
        [
          t("learners.form.previousSchool"),
          value.previous_school,
        ],
      ],
    },
    {
      key: "guardian",
      rows: [
        [
          t("common.name"),
          `${value.guardian_name} (${t(`learners.relationships.${value.relationship}`)})`,
        ],
        [
          t("applications.form.phone"),
          value.guardian_phone,
        ],
        [
          t("common.email"),
          value.guardian_email,
        ],
        [
          t("applications.form.occupation"),
          value.guardian_occupation,
        ],
        [
          t("applications.form.address"),
          value.guardian_address,
        ],
      ],
    },
  ];
});

function decide(move: Decision) {
  decision.value = move;
  decisionOpen.value = true;
}

function onSaved(value: Application) {
  data.value = { data: value };
}
</script>

<template>
  <div class="space-y-6">
    <UButton
      :label="t('applications.detail.back')"
      :to="localePath('/applications')"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
      class="-ms-2.5"
    />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('applications.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="application"
        key="content"
        class="space-y-6"
      >
        <header class="surface space-y-5 p-6">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 class="type-app-title text-highlighted">
                {{ [application.first_name, application.middle_name, application.last_name].filter(Boolean).join(" ") }}
              </h1>

              <p class="text-sm text-muted">
                {{ application.level_name }} · {{ application.intake_name }} · {{ application.reference }}
              </p>
            </div>

            <UBadge
              :label="t(`applications.statuses.${application.status}`)"
              :color="applicationStatusColor[application.status]"
              variant="subtle"
              size="lg"
            />
          </div>

          <p
            v-if="application.status === 'offered' && application.offer_expires_on"
            class="text-sm text-default"
          >
            {{ t("applications.track.answerBy", { date: formatDay(application.offer_expires_on, locale) }) }}
          </p>

          <div
            v-if="moves.length > 0 || application.learner_id"
            class="flex flex-wrap gap-2"
          >
            <UButton
              v-if="application.status === 'accepted' && canManage"
              :label="t('applications.enrol.action')"
              icon="i-lucide-user-plus"
              @click="enrolOpen = true"
            />

            <UButton
              v-if="application.learner_id && can('learners.view')"
              :label="t('applications.detail.openLearner')"
              :to="localePath(`/learners/${application.learner_id}`)"
              icon="i-lucide-backpack"
              variant="soft"
            />

            <UButton
              v-for="move in moves"
              :key="move"
              :label="t(`applications.decision.actions.${move}`)"
              :color="isMain(move) ? 'primary' : isDanger(move) ? 'error' : 'neutral'"
              :variant="isMain(move) ? 'solid' : isDanger(move) ? 'ghost' : 'outline'"
              @click="decide(move)"
            />
          </div>
        </header>

        <div class="grid gap-6 lg:grid-cols-2">
          <section
            v-for="section in sections"
            :key="section.key"
            class="surface overflow-hidden"
          >
            <h3 class="border-b border-default px-5 py-3 text-sm font-semibold text-highlighted">
              {{ t(`applications.form.sections.${section.key}`) }}
            </h3>

            <dl class="divide-y divide-default">
              <div
                v-for="[label, value] in section.rows"
                :key="String(label)"
                class="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,10rem)_1fr] sm:gap-4 sm:px-5"
              >
                <dt class="text-muted">
                  {{ label }}
                </dt>

                <dd class="break-words text-highlighted">
                  {{ value || t("learners.profile.notRecorded") }}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <section
          v-if="application.message"
          class="surface space-y-2 p-5 text-sm"
        >
          <h3 class="font-semibold text-highlighted">
            {{ t("applications.form.message") }}
          </h3>

          <p class="whitespace-pre-line text-default">
            {{ application.message }}
          </p>
        </section>

        <section class="surface space-y-4 p-5">
          <h3 class="text-sm font-semibold text-highlighted">
            {{ t("applications.detail.history") }}
          </h3>

          <ol class="space-y-3 text-sm">
            <li
              v-for="event in application.events"
              :key="event.id"
              class="flex justify-between gap-4"
            >
              <div>
                <p class="text-highlighted">
                  {{ t(`applications.statuses.${event.to_status}`) }}
                  <span class="text-muted">· {{ event.by_family ? t("applications.detail.byFamily") : t("applications.detail.byStaff") }}</span>
                </p>

                <p
                  v-if="event.note"
                  class="whitespace-pre-line text-muted"
                >
                  {{ event.note }}
                </p>
              </div>

              <time
                :datetime="event.created_at"
                class="shrink-0 text-muted"
              >{{ formatDay(event.created_at.slice(0, 10), locale) }}</time>
            </li>
          </ol>
        </section>

        <ApplicationsDecisionForm
          v-model:open="decisionOpen"
          :application="application"
          :status="decision"
          :institution="institution"
          @saved="onSaved"
        />

        <ApplicationsEnrolForm
          v-model:open="enrolOpen"
          :application="application"
          :institution="institution"
          @saved="onSaved"
        />
      </div>
    </div>
  </div>
</template>
