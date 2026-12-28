<script lang="ts" setup>
import type { SchoolRequest } from "@athena/contracts";
import { declineSchoolRequestSchema } from "@athena/contracts";

const { request, hostSuffix } = defineProps<{ request: SchoolRequest; hostSuffix: string }>();
const emit = defineEmits<{ decided: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const { run, pending } = useApiAction();

const approving = ref<boolean>(false);
const declining = ref<boolean>(false);
const state = reactive<{ reason: string }>({ reason: "" });
const ready = computed<boolean>(() => declineSchoolRequestSchema.safeParse(state).success);

const country = computed<string>(() =>
  new Intl.DisplayNames([locale.value], { type: "region" }).of(request.country_code) ?? request.country_code);

const facts = computed(() => [
  {
    label: t("platform.schools.form.slug"),
    value: request.slug,
  },
  {
    label: t("requestSchool.country"),
    value: country.value,
  },
  {
    label: t("platform.schools.form.timezone"),
    value: request.timezone,
  },
  {
    label: t("platform.schools.form.administrator"),
    value: request.admin_name,
  },
  {
    label: t("common.email"),
    value: request.admin_email,
  },
  {
    label: t("requestSchool.phone"),
    value: request.phone,
  },
  {
    label: t("console.requests.sent"),
    value: formatDateTime(request.created_at, locale.value),
  },
  {
    label: t("console.requests.decidedBy"),
    value: request.decided_by_name,
  },
  {
    label: t("console.requests.decidedAt"),
    value: request.decided_at && formatDateTime(request.decided_at, locale.value),
  },
].filter(fact => fact.value));

function close() {
  open.value = false;
  emit("decided");
}

async function decline() {
  if (!ready.value) return;
  const result = await run(() => $fetch(`/api/platform/requests/${request.id}/decline`, {
    method: "POST",
    body: { ...state },
  }));
  if (result) close();
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="request.name"
    :ui="{ content: 'max-w-lg' }"
  >
    <template #body>
      <div class="space-y-8">
        <dl class="divide-y divide-default">
          <div
            v-for="fact in facts"
            :key="fact.label"
            class="grid gap-1 py-3 sm:grid-cols-[9rem_1fr] sm:gap-4"
          >
            <dt class="text-sm text-muted">
              {{ fact.label }}
            </dt>

            <dd class="text-sm break-words text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>

        <section
          v-for="text in [
            { label: t('requestSchool.note'), value: request.note },
            { label: t('console.requests.reason'), value: request.decline_reason },
          ].filter(item => item.value)"
          :key="text.label"
          class="space-y-1"
        >
          <h3 class="text-base font-semibold text-highlighted">
            {{ text.label }}
          </h3>

          <p class="text-sm whitespace-pre-line text-default">
            {{ text.value }}
          </p>
        </section>

        <div
          v-if="request.status === 'pending'"
          v-auto-animate
        >
          <div
            v-if="!declining"
            class="flex flex-wrap gap-2"
          >
            <UButton
              :label="t('platform.schools.approve.review')"
              icon="i-lucide-check"
              @click="approving = true"
            />

            <UButton
              :label="t('console.requests.decline')"
              color="error"
              variant="outline"
              @click="declining = true"
            />
          </div>

          <UForm
            v-else
            :state="state"
            class="space-y-5"
            @submit="decline"
          >
            <UFormField
              :label="t('console.requests.reason')"
              :help="t('console.requests.reasonHelp')"
              name="reason"
              required
            >
              <UTextarea
                v-model="state.reason"
                :placeholder="t('placeholders.declineReason')"
                :maxlength="500"
                :rows="4"
                autofocus
                class="w-full"
              />
            </UFormField>

            <div class="flex justify-end gap-2">
              <UButton
                :label="t('common.cancel')"
                color="neutral"
                variant="ghost"
                @click="declining = false"
              />

              <UButton
                type="submit"
                :label="t('console.requests.decline')"
                color="error"
                :disabled="!ready"
                :loading="pending"
              />
            </div>
          </UForm>
        </div>
      </div>

      <PlatformSchoolForm
        v-model:open="approving"
        :host-suffix="hostSuffix"
        :request="request"
        @created="close"
      />
    </template>
  </USlideover>
</template>
