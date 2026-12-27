<script lang="ts" setup>
import type { IdCardLearner, Institution } from "@athena/contracts";
import type { IdCardOptions } from "~/composables/useIdCardOptions";

/** One student ID card at bank card size (85.6 × 54 mm), front and back. Always light: it is printed. */
const { learner, institution, options, validUntil = null, stacked = false } = defineProps<{
  learner: IdCardLearner;
  institution: Institution;
  options: IdCardOptions;
  validUntil?: string | null;
  /** The back below the front, for a narrow preview. */
  stacked?: boolean;
}>();

const { t, locale } = useI18n();
const terms = useAcademicTerms(() => institution);
const { logoUrl, primaryColor } = useTenant();
const onPrimary = computed<string>(() => needsDarkText(primarySwatch(primaryColor.value))
  ? "text-highlighted"
  : "text-inverted");

const failedPhoto = ref<boolean>(false);
const photo = computed<string | null>(() => learner.photo_version && !failedPhoto.value
  ? `/api/learners/${learner.id}/photo?v=${learner.photo_version}`
  : null);

const facts = computed(() => [
  {
    label: t("learners.idCard.number"),
    value: learner.admission_number,
  },
  { label: terms.value.class, value: learner.class_name ?? t("learners.notPlaced") },
  ...(options.birthDate && learner.date_of_birth
    ? [
        {
          label: t("learners.idCard.born"),
          value: formatDay(learner.date_of_birth, locale.value),
        },
      ]
    : []),
  ...(options.house && learner.house_name
    ? [
        {
          label: t("learners.form.house"),
          value: learner.house_name,
        },
      ]
    : []),
]);
const address = computed<string>(() => [
  institution.address_line1,
  institution.city,
  institution.region,
].filter(Boolean).join(", "));
</script>

<template>
  <article
    class="id-card light"
    :class="{ 'flex-col gap-3': stacked }"
    :data-layout="options.layout"
    :aria-label="t('learners.idCard.of', { name: learner.name })"
  >
    <div class="id-card-side bg-default text-default">
      <header
        class="flex items-center gap-[2mm] bg-primary px-[3.5mm] py-[2mm]"
        :class="onPrimary"
      >
        <img
          v-if="logoUrl"
          :src="logoUrl"
          alt=""
          class="h-[7mm] max-w-[14mm] shrink-0 object-contain"
        >

        <div class="min-w-0">
          <p class="line-clamp-2 text-[2.9mm] leading-tight font-semibold">
            {{ institution.name }}
          </p>

          <p class="text-[2.1mm] leading-tight">
            {{ t("learners.idCard.title") }}
          </p>
        </div>
      </header>

      <div
        class="flex min-h-0 flex-1 gap-[3.5mm] px-[3.5mm] py-[2.5mm]"
        :class="options.layout === 'portrait' ? 'flex-col items-center text-center' : 'items-center'"
      >
        <img
          v-if="photo"
          :src="photo"
          alt=""
          class="h-[27mm] w-[21mm] shrink-0 rounded-[1mm] object-cover"
          @error="failedPhoto = true"
        >

        <span
          v-else
          class="flex h-[27mm] w-[21mm] shrink-0 items-center justify-center rounded-[1mm] border border-default text-[7mm] font-semibold text-dimmed"
        >{{ generateInitials(learner.name) }}</span>

        <div class="min-w-0 space-y-[1.4mm]">
          <p class="line-clamp-2 text-[3.7mm] leading-tight font-semibold text-highlighted">
            {{ learner.name }}
          </p>

          <dl class="space-y-[0.7mm] text-[2.5mm] leading-tight">
            <div
              v-for="fact in facts"
              :key="fact.label"
            >
              <dt class="inline text-muted">
                {{ fact.label }}:
              </dt>

              <dd class="inline font-medium text-highlighted">
                {{ fact.value }}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <p
        v-if="validUntil"
        class="border-t border-default px-[3.5mm] py-[1.2mm] text-[2.2mm] text-muted"
      >
        {{ t("learners.idCard.valid", { date: formatDay(validUntil, locale) }) }}
      </p>
    </div>

    <div
      v-if="options.back"
      class="id-card-side bg-default text-default"
    >
      <div
        class="flex min-h-0 flex-1 items-center gap-[3.5mm] p-[3.5mm]"
        :class="options.layout === 'portrait' ? 'flex-col justify-center text-center' : ''"
      >
        <LearnersQrCode
          :learner-id="learner.id"
          :name="learner.name"
          class="w-[29mm] shrink-0"
        />

        <div class="min-w-0 space-y-[1.8mm] text-[2.4mm] leading-snug">
          <div>
            <p class="font-semibold text-highlighted">
              {{ t("learners.idCard.found") }}
            </p>

            <p>{{ institution.name }}</p>

            <p v-if="address">
              {{ address }}
            </p>

            <p v-if="institution.phone">
              {{ formatPhone(institution.phone) }}
            </p>
          </div>

          <div v-if="options.contact && learner.contact_phone">
            <p class="font-semibold text-highlighted">
              {{ t("learners.idCard.emergency") }}
            </p>

            <p>{{ formatPhone(learner.contact_phone) }}</p>
          </div>
        </div>
      </div>

      <p class="border-t border-default px-[3.5mm] py-[1.2mm] text-[2.2mm] text-muted">
        {{ t("learners.idCard.scan") }}
      </p>
    </div>
  </article>
</template>
