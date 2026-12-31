<script lang="ts" setup>
import type { IdCardLearner, Institution } from "@athena/contracts";
import type { IdCardOptions } from "~/composables/useIdCardOptions";

/**
 * One student ID card at CR-80 bank card size (85.6 × 54 mm), front and back. Always light: it is printed.
 * Uses only solid fills, uniform rounded corners and borders so browser print and vector PDF match identically.
 */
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

const portrait = computed<boolean>(() => options.layout === "portrait");
const onPrimary = computed<string>(() => needsDarkText(primarySwatch(primaryColor.value))
  ? "text-highlighted"
  : "text-inverted");

const failedPhoto = ref<boolean>(false);
const failedLogo = ref<string | null>(null);
const photo = computed<string | null>(() => learner.photo_version && !failedPhoto.value
  ? `/api/learners/${learner.id}/photo?v=${learner.photo_version}`
  : null);
const logo = computed<string | null>(() => logoUrl.value && logoUrl.value !== failedLogo.value
  ? logoUrl.value
  : null);

const secondaryFacts = computed(() => [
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

const classLabel = computed<string>(() => learner.class_name ?? t("learners.notPlaced"));
const address = computed<string>(() => [
  institution.address_line1,
  institution.city,
  institution.region,
].filter(Boolean).join(", "));
const validLabel = computed<string | null>(() => validUntil
  ? t("learners.idCard.valid", {
      date: formatDay(validUntil, locale.value),
    })
  : null);
</script>

<template>
  <article
    class="id-card light"
    :class="stacked ? 'flex-col gap-4' : 'gap-[3mm]'"
    :data-layout="options.layout"
    :aria-label="t('learners.idCard.of', { name: learner.name })"
  >
    <!-- Front -->
    <div class="id-card-side bg-default text-default">
      <header
        class="bg-primary"
        :class="[
          onPrimary,
          portrait
            ? 'flex flex-col items-center gap-[1.2mm] px-[3mm] pt-[2.8mm] pb-[2.4mm] text-center'
            : 'flex items-center justify-between gap-[2mm] px-[3.5mm] py-[2.2mm]',
        ]"
      >
        <div
          class="flex min-w-0 items-center"
          :class="portrait ? 'flex-col gap-[1.2mm]' : 'gap-[2.2mm]'"
        >
          <span
            v-if="logo"
            class="flex shrink-0 items-center justify-center rounded-[1.2mm] bg-default p-[0.7mm]"
          >
            <img
              :src="logo"
              alt=""
              class="object-contain"
              :class="portrait ? 'h-[6.5mm] max-w-[14mm]' : 'h-[6.2mm] max-w-[13mm]'"
              @error="failedLogo = logoUrl"
            >
          </span>

          <div class="min-w-0">
            <p
              class="line-clamp-2 font-bold leading-[1.15] tracking-tight"
              :class="portrait ? 'text-[2.65mm]' : 'text-[2.85mm]'"
            >
              {{ institution.name }}
            </p>

            <p class="mt-[0.4mm] text-[1.7mm] font-semibold uppercase tracking-[0.12em]">
              {{ t("learners.idCard.title") }}
            </p>
          </div>
        </div>

        <span
          v-if="!portrait && institution.code"
          class="shrink-0 rounded-[1mm] border border-current/25 px-[1.5mm] py-[0.5mm] text-[1.85mm] font-semibold tracking-wider tabular-nums"
        >
          {{ institution.code }}
        </span>
      </header>

      <div
        class="h-[0.7mm] shrink-0 bg-primary/25"
        aria-hidden="true"
      />

      <!-- Landscape Front Body -->
      <div
        v-if="!portrait"
        class="flex min-h-0 flex-1 items-center gap-[3.5mm] px-[3.5mm] py-[2.3mm]"
      >
        <div class="flex h-[27.5mm] w-[21.5mm] shrink-0 items-center justify-center overflow-hidden rounded-[1.6mm] border-[0.35mm] border-primary/35 bg-primary/10">
          <img
            v-if="photo"
            :src="photo"
            alt=""
            class="size-full object-cover"
            @error="failedPhoto = true"
          >

          <span
            v-else
            class="text-[6.5mm] font-bold tracking-tight text-primary"
          >{{ generateInitials(learner.name) }}</span>
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-[1.8mm]">
          <div class="space-y-[1mm]">
            <p class="line-clamp-2 text-[3.65mm] font-bold leading-[1.15] tracking-tight text-highlighted">
              {{ learner.name }}
            </p>

            <div class="flex flex-wrap items-center gap-[1.2mm]">
              <span class="inline-block rounded-[0.9mm] bg-primary/10 px-[1.8mm] py-[0.45mm] text-[2.1mm] font-semibold leading-tight text-primary">
                {{ classLabel }}
              </span>
            </div>
          </div>

          <dl class="grid grid-cols-2 gap-x-[2.5mm] gap-y-[1.2mm] border-t border-default pt-[1.4mm]">
            <div class="col-span-2 min-w-0">
              <dt class="text-[1.65mm] font-semibold uppercase tracking-[0.08em] text-muted">
                {{ t("learners.idCard.number") }}
              </dt>

              <dd class="truncate text-[2.45mm] font-semibold tabular-nums text-highlighted">
                {{ learner.admission_number }}
              </dd>
            </div>

            <div
              v-for="fact in secondaryFacts"
              :key="fact.label"
              class="min-w-0"
              :class="secondaryFacts.length === 1 ? 'col-span-2' : ''"
            >
              <dt class="text-[1.65mm] font-semibold uppercase tracking-[0.08em] text-muted">
                {{ fact.label }}
              </dt>

              <dd class="truncate text-[2.3mm] font-medium tabular-nums text-highlighted">
                {{ fact.value }}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <!-- Portrait Front Body -->
      <div
        v-else
        class="flex min-h-0 flex-1 flex-col items-center justify-between gap-[2mm] px-[3.2mm] py-[2.8mm] text-center"
      >
        <div class="flex flex-col items-center gap-[1.8mm]">
          <div class="flex h-[27mm] w-[21.5mm] shrink-0 items-center justify-center overflow-hidden rounded-[1.8mm] border-[0.35mm] border-primary/35 bg-primary/10">
            <img
              v-if="photo"
              :src="photo"
              alt=""
              class="size-full object-cover"
              @error="failedPhoto = true"
            >

            <span
              v-else
              class="text-[6.5mm] font-bold tracking-tight text-primary"
            >{{ generateInitials(learner.name) }}</span>
          </div>

          <div class="space-y-[1mm]">
            <p class="line-clamp-2 text-[3.45mm] font-bold leading-[1.15] tracking-tight text-highlighted">
              {{ learner.name }}
            </p>

            <span class="inline-block rounded-[0.9mm] bg-primary/10 px-[2mm] py-[0.45mm] text-[2.05mm] font-semibold leading-tight text-primary">
              {{ terms.class }} · {{ classLabel }}
            </span>
          </div>
        </div>

        <dl class="grid w-full grid-cols-2 gap-x-[2mm] gap-y-[1.3mm] rounded-[1.4mm] border border-default bg-muted/50 px-[2.4mm] py-[1.6mm] text-start">
          <div class="col-span-2 min-w-0">
            <dt class="text-[1.6mm] font-semibold uppercase tracking-[0.08em] text-muted">
              {{ t("learners.idCard.number") }}
            </dt>

            <dd class="truncate text-[2.35mm] font-semibold tabular-nums text-highlighted">
              {{ learner.admission_number }}
            </dd>
          </div>

          <div
            v-for="fact in secondaryFacts"
            :key="fact.label"
            class="min-w-0"
            :class="secondaryFacts.length === 1 ? 'col-span-2' : ''"
          >
            <dt class="text-[1.6mm] font-semibold uppercase tracking-[0.08em] text-muted">
              {{ fact.label }}
            </dt>

            <dd class="truncate text-[2.2mm] font-medium tabular-nums text-highlighted">
              {{ fact.value }}
            </dd>
          </div>
        </dl>
      </div>

      <footer
        class="flex items-center border-t border-default bg-muted/60 px-[3.5mm] py-[1.3mm] text-[1.95mm] text-muted"
        :class="portrait ? 'justify-center' : 'justify-between gap-[2mm]'"
      >
        <span class="truncate font-medium">
          {{ validLabel ?? institution.code ?? institution.name }}
        </span>

        <span
          v-if="!portrait && validLabel"
          class="shrink-0 font-medium tabular-nums"
        >
          {{ institution.code }}
        </span>
      </footer>
    </div>

    <!-- Back -->
    <div
      v-if="options.back"
      class="id-card-side bg-default text-default"
    >
      <div
        class="h-[2.4mm] shrink-0 bg-primary"
        aria-hidden="true"
      />

      <div
        class="h-[0.6mm] shrink-0 bg-primary/25"
        aria-hidden="true"
      />

      <div
        class="flex min-h-0 flex-1 items-center gap-[3.2mm] p-[3.2mm]"
        :class="portrait ? 'flex-col justify-between text-center' : ''"
      >
        <div class="shrink-0 rounded-[1.6mm] border border-default bg-default p-[1.4mm]">
          <LearnersQrCode
            :learner-id="learner.id"
            :name="learner.name"
            :class="portrait ? 'w-[26mm]' : 'w-[27mm]'"
          />
        </div>

        <div
          class="flex min-w-0 flex-1 flex-col justify-center gap-[2mm] text-[2.2mm] leading-snug"
          :class="portrait ? 'w-full items-center' : ''"
        >
          <div class="space-y-[0.4mm]">
            <p class="text-[1.7mm] font-semibold uppercase tracking-[0.08em] text-primary">
              {{ t("learners.idCard.found") }}
            </p>

            <p class="font-semibold text-highlighted">
              {{ institution.name }}
            </p>

            <p
              v-if="address"
              class="text-muted"
            >
              {{ address }}
            </p>

            <p
              v-if="institution.phone"
              class="font-medium tabular-nums text-default"
            >
              {{ formatPhone(institution.phone) }}
            </p>
          </div>

          <div
            v-if="options.contact && learner.contact_phone"
            class="w-full rounded-[1.3mm] border border-primary/25 bg-primary/8 px-[2.2mm] py-[1.2mm]"
          >
            <p class="text-[1.65mm] font-semibold uppercase tracking-[0.08em] text-primary">
              {{ t("learners.idCard.emergency") }}
            </p>

            <p class="mt-[0.2mm] text-[2.45mm] font-semibold tabular-nums text-highlighted">
              {{ formatPhone(learner.contact_phone) }}
            </p>
          </div>
        </div>
      </div>

      <footer class="border-t border-default bg-muted/60 px-[3.5mm] py-[1.3mm] text-center text-[1.95mm] text-muted">
        {{ t("learners.idCard.scan") }}
      </footer>
    </div>
  </article>
</template>
