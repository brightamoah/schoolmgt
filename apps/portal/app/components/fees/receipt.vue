<script lang="ts" setup>
import type { Institution, InvoiceDesign, Payment } from "@athena/contracts";
import { amountColors, DEFAULT_INVOICE_DESIGN } from "@athena/contracts";
import { temporaryReference } from "~/lib/device/paymentChange";

/**
 * One payment receipt, in the colours, logo, layout and receipt paper size of the school's billing design.
 * Always light: it is meant to be printed. No shadows, gradients or rotated parts, which the PDF does not draw.
 */
const { payment, institution, design = DEFAULT_INVOICE_DESIGN, owedMinor = null, unsent = false } = defineProps<{
  payment: Payment;
  institution: Institution;
  design?: InvoiceDesign;
  /** What the learner owes now; left out when several receipts are printed together. */
  owedMinor?: number | null;
  /** Made without internet: what it pays for is not known yet, and maybe not its number either. */
  unsent?: boolean;
}>();

const { t, locale } = useI18n();
const { logoUrl, primaryColor } = useTenant();
const money = useMoney(() => payment.currency);

const modern = computed<boolean>(() => design.layout === "modern");
const paper = computed(() => design.receipt_paper_size ?? "a5");
const narrow = computed<boolean>(() => paper.value === "thermal_80" || paper.value === "a6");
const sizeClass = computed<string>(() => {
  if (paper.value === "thermal_80") return "text-[10px]";
  if (paper.value === "a6") return "text-[10.5px]";
  if (paper.value === "a4" || paper.value === "letter") return "text-[13px]";
  return "text-[12px]";
});
const dashes = computed<number>(() => {
  if (paper.value === "thermal_80") return 24;
  if (paper.value === "a6") return 30;
  if (paper.value === "a4" || paper.value === "letter") return 54;
  return 42;
});

const accent = computed<string>(() => design.accent_color ?? "var(--ui-primary)");
const onAccent = computed<string>(() => needsDarkText(design.accent_color ?? primarySwatch(primaryColor.value))
  ? "text-highlighted"
  : "text-inverted");
const failedLogo = ref<string | null>(null);
const logo = computed<string | null>(() =>
  design.show_logo && logoUrl.value !== failedLogo.value
    ? logoUrl.value
    : null);
const contact = computed<string[]>(() => design.show_contact
  ? schoolContactLines(institution)
  : []);

const reversed = computed<boolean>(() => payment.status === "reversed");
const colors = computed(() => amountColors(design, owedMinor ?? 0));
/** What no invoice has used yet. */
const unusedMinor = computed<number>(() => unsent
  ? 0
  : payment.amount_minor - payment.allocations.reduce((sum, item) => sum + item.amount_minor, 0));

const number = computed<string>(() => payment.receipt_number
  || t("fees.receipt.temporary", {
    reference: temporaryReference(payment.id),
  }));
const thanks = computed<string>(() => {
  if (!unsent) return t("fees.receipt.thanks");
  return t(payment.receipt_number
    ? "fees.receipt.noteNumbered"
    : "fees.receipt.noteTemporary");
});

const learnerSubtitle = computed<string>(() => [
  payment.learner.class_name,
  payment.learner.admission_number,
].filter(Boolean).join(" · "));

const facts = computed(() => [
  {
    label: t("fees.payment.receivedOn"),
    value: formatDay(payment.received_on, locale.value),
  },
  {
    label: t("fees.payment.method"),
    value: t(`fees.methods.${payment.method}`),
  },
  {
    label: t("fees.payment.reference"),
    value: payment.reference,
  },
  {
    label: t("fees.receipt.from"),
    value: payment.paid_by,
  },
].filter(fact => fact.value));

const modernRows = computed(() => [
  ...(payment.paid_by
    ? [
        {
          label: t("fees.receipt.from"),
          value: payment.paid_by,
          sub: null,
        },
      ]
    : []),
  {
    label: t("fees.receipt.for"),
    value: payment.learner.name,
    sub: learnerSubtitle.value || null,
  },
  {
    label: t("fees.payment.receivedOn"),
    value: formatDay(payment.received_on, locale.value),
    sub: null,
  },
  {
    label: t("fees.payment.method"),
    value: t(`fees.methods.${payment.method}`),
    sub: payment.reference
      ? `${t("fees.payment.reference")}: ${payment.reference}`
      : null,
  },
]);
</script>

<template>
  <!-- Modern official receipt -->
  <article
    v-if="modern"
    class="sheet print-sheet light flex flex-col bg-default text-default ring ring-default"
    :class="sizeClass"
    :style="{ '--sheet-accent': accent }"
  >
    <div
      class="h-[3px] shrink-0 bg-(--sheet-accent)"
      aria-hidden="true"
    />

    <div
      class="flex flex-1 flex-col"
      :class="narrow ? 'px-[1.5em] py-[1.4em]' : 'px-[2.6em] py-[2.1em]'"
    >
      <header
        class="border-b-2 border-(--sheet-accent) pb-[1.2em]"
        :class="narrow ? 'flex flex-col items-center gap-[0.7em] text-center' : 'flex items-start justify-between gap-[1.8em]'"
      >
        <div
          class="flex min-w-0 items-center"
          :class="narrow ? 'flex-col gap-[0.6em]' : 'gap-[1em]'"
        >
          <img
            v-if="logo"
            :src="logo"
            alt=""
            class="shrink-0 object-contain"
            :class="narrow ? 'max-h-[3.2em] max-w-[7em]' : 'max-h-[3.8em] max-w-[8em]'"
            @error="failedLogo = logoUrl"
          >

          <div class="min-w-0">
            <p
              class="font-bold leading-tight tracking-tight text-highlighted"
              :class="narrow ? 'text-[1.25em]' : 'text-[1.4em]'"
            >
              {{ institution.name }}
            </p>

            <p
              v-for="line in contact"
              :key="line"
              class="mt-[0.18em] text-[0.84em] leading-snug text-muted"
            >
              {{ line }}
            </p>
          </div>
        </div>

        <div
          class="shrink-0"
          :class="narrow ? 'w-full border-t border-default pt-[0.7em] text-center' : 'text-end'"
        >
          <h1 class="text-[0.88em] font-bold uppercase tracking-[0.14em] text-(--sheet-accent)">
            {{ t("fees.receipt.title") }}
          </h1>

          <p class="mt-[0.2em] text-[1.15em] font-semibold leading-tight tabular-nums text-highlighted">
            {{ number }}
          </p>
        </div>
      </header>

      <div
        v-if="reversed"
        class="mt-[1.2em] border-2 border-error px-[1em] py-[0.55em] text-center text-error"
      >
        <p class="font-bold uppercase tracking-[0.1em]">
          {{ t("fees.receipt.reversed") }}
        </p>

        <p
          v-if="payment.reversal_reason"
          class="mt-[0.2em] text-[0.9em]"
        >
          {{ payment.reversal_reason }}
        </p>
      </div>

      <dl class="mt-[1.2em] divide-y divide-default border-y border-default">
        <div
          v-for="row in modernRows"
          :key="row.label"
          class="flex items-baseline justify-between gap-[1.2em] py-[0.6em]"
        >
          <dt class="shrink-0 text-[0.9em] text-muted">
            {{ row.label }}
          </dt>

          <dd class="min-w-0 break-words text-end">
            <span class="font-semibold text-highlighted">{{ row.value }}</span>

            <span
              v-if="row.sub"
              class="block text-[0.86em] tabular-nums text-muted"
            >{{ row.sub }}</span>
          </dd>
        </div>
      </dl>

      <section
        v-if="payment.allocations.length > 0 || unusedMinor > 0"
        class="mt-[1.4em]"
      >
        <table class="w-full border-collapse">
          <thead>
            <tr class="border-b border-inverted/25">
              <th class="py-[0.45em] text-start text-[0.82em] font-semibold uppercase tracking-[0.08em] text-muted">
                {{ t("fees.receipt.paidFor") }}
              </th>

              <th class="py-[0.45em] text-end text-[0.82em] font-semibold uppercase tracking-[0.08em] text-muted">
                {{ t("fees.amount") }}
              </th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="item in payment.allocations"
              :key="item.invoice_number"
              class="break-inside-avoid border-b border-default last:border-b-0"
            >
              <td class="py-[0.6em] pe-[1em]">
                <span class="block font-medium text-highlighted">{{ item.title }}</span>

                <span class="block text-[0.86em] tabular-nums text-muted">{{ item.invoice_number }}</span>
              </td>

              <td class="py-[0.6em] text-end font-medium tabular-nums text-highlighted">
                {{ money(item.amount_minor) }}
              </td>
            </tr>

            <tr
              v-if="unusedMinor > 0"
              class="border-b border-default last:border-b-0"
            >
              <td class="py-[0.6em] pe-[1em]">
                {{ t("fees.receipt.credit") }}
              </td>

              <td class="py-[0.6em] text-end font-medium tabular-nums text-highlighted">
                {{ money(unusedMinor) }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <div class="mt-[1.2em] border-t-2 border-(--sheet-accent) pt-[0.85em]">
        <div class="flex items-baseline justify-between gap-[1em]">
          <span class="text-[1.05em] font-semibold text-highlighted">
            {{ t("fees.receipt.amount") }}
          </span>

          <span
            class="text-[1.55em] font-bold leading-none tabular-nums"
            :class="reversed ? 'text-muted line-through' : ''"
            :style="reversed ? undefined : { color: colors.paid }"
          >{{ money(payment.amount_minor) }}</span>
        </div>

        <div
          v-if="owedMinor !== null"
          class="mt-[0.65em] flex items-baseline justify-between gap-[1em] border-t border-default pt-[0.6em]"
        >
          <span class="text-[0.95em] font-medium text-muted">
            {{ t("fees.receipt.owed") }}
          </span>

          <span
            class="text-[1.08em] font-semibold tabular-nums"
            :style="{ color: colors.balance }"
          >{{ money(owedMinor) }}</span>
        </div>
      </div>

      <!-- Perforated cut / tear line. Small blocks, because the PDF draws dashed borders as a solid line. -->
      <div
        class="mt-[1.8em] flex justify-between"
        aria-hidden="true"
      >
        <span
          v-for="dash in dashes"
          :key="dash"
          class="h-px w-[0.55em] bg-inverted/30"
        />
      </div>

      <footer class="mt-auto pt-[1.5em]">
        <div
          class="flex items-end justify-between gap-[1.2em]"
          :class="narrow && design.signature_label ? 'flex-col items-center gap-[1.6em]' : ''"
        >
          <span
            class="inline-block border-2 px-[0.75em] py-[0.2em] text-[0.82em] font-bold uppercase tracking-[0.16em]"
            :style="{ color: reversed ? 'var(--ui-error)' : colors.paid, borderColor: reversed ? 'var(--ui-error)' : colors.paid }"
          >
            {{ reversed ? t("fees.payment.reversed") : t("fees.states.paid") }}
          </span>

          <p
            v-if="design.signature_label"
            class="w-[14em] border-t border-inverted pt-[0.35em] text-center text-[0.88em] text-muted"
          >
            {{ design.signature_label }}
          </p>
        </div>

        <p class="mt-[1.3em] border-t border-default pt-[0.85em] text-center text-[0.85em] text-muted">
          {{ thanks }}
        </p>
      </footer>
    </div>
  </article>

  <!-- Original receipt design -->
  <article
    v-else
    class="sheet print-sheet light flex flex-col bg-default text-default ring ring-default"
    :class="sizeClass"
    :style="{ '--sheet-accent': accent }"
  >
    <header
      class="bg-(--sheet-accent)"
      :class="[
        onAccent,
        narrow
          ? 'flex flex-col items-center gap-[0.8em] px-[1.5em] py-[1.2em] text-center'
          : 'flex items-center justify-between gap-[2em] px-[2.6em] py-[1.8em]',
      ]"
    >
      <div
        class="flex min-w-0 items-center"
        :class="narrow ? 'flex-col gap-[0.6em]' : 'gap-[1.1em]'"
      >
        <img
          v-if="logo"
          :src="logo"
          alt=""
          class="box-content max-h-[3.8em] max-w-[8em] shrink-0 bg-default object-contain p-[0.4em]"
          @error="failedLogo = logoUrl"
        >

        <div class="min-w-0">
          <p class="text-[1.45em] font-semibold leading-tight tracking-tight">
            {{ institution.name }}
          </p>

          <p
            v-for="line in contact"
            :key="line"
            class="mt-[0.2em] text-[0.85em] leading-snug"
          >
            {{ line }}
          </p>
        </div>
      </div>

      <div
        class="shrink-0"
        :class="narrow ? 'text-center' : 'text-end'"
      >
        <h1 class="text-[1.45em] font-semibold leading-tight tracking-tight">
          {{ t("fees.receipt.title") }}
        </h1>

        <p class="mt-[0.2em] tabular-nums">
          {{ number }}
        </p>
      </div>
    </header>

    <div
      v-if="reversed"
      class="mt-[1.8em] border-2 border-error px-[1em] py-[0.6em] text-center text-error"
      :class="narrow ? 'mx-[1.5em]' : 'mx-[2.6em]'"
    >
      <p class="text-[1.2em] font-semibold">
        {{ t("fees.receipt.reversed") }}
      </p>

      <p v-if="payment.reversal_reason">
        {{ payment.reversal_reason }}
      </p>
    </div>

    <section
      class="py-[1.8em] text-center"
      :class="narrow ? 'px-[1.5em]' : 'px-[2.6em]'"
    >
      <p class="text-muted">
        {{ t("fees.receipt.amount") }}
      </p>

      <p
        class="font-semibold leading-tight tracking-tight tabular-nums"
        :class="[
          narrow ? 'text-[2.4em]' : 'text-[3.2em]',
          reversed ? 'text-muted line-through' : '',
        ]"
        :style="reversed ? undefined : { color: colors.paid }"
      >
        {{ money(payment.amount_minor) }}
      </p>
    </section>

    <!-- The tear line. Small blocks, because the PDF draws dashed borders as a solid line. -->
    <div
      class="flex justify-between"
      :class="narrow ? 'mx-[1.5em]' : 'mx-[2.6em]'"
      aria-hidden="true"
    >
      <span
        v-for="dash in dashes"
        :key="dash"
        class="h-px w-[0.6em] bg-inverted/40"
      />
    </div>

    <section
      class="grid py-[1.6em]"
      :class="narrow ? 'grid-cols-1 gap-[1.2em] px-[1.5em]' : 'grid-cols-2 gap-[2.4em] px-[2.6em]'"
    >
      <div class="min-w-0">
        <p class="text-[0.9em] text-muted">
          {{ t("fees.receipt.for") }}
        </p>

        <p class="text-[1.35em] font-semibold leading-snug tracking-tight text-highlighted">
          {{ payment.learner.name }}
        </p>

        <p
          v-if="payment.learner.class_name"
          class="mt-[0.2em] font-medium text-highlighted"
        >
          {{ payment.learner.class_name }}
        </p>

        <p class="mt-[0.2em] tabular-nums text-muted">
          {{ payment.learner.admission_number }}
        </p>
      </div>

      <dl class="space-y-[0.4em]">
        <div
          v-for="fact in facts"
          :key="fact.label"
          class="flex justify-between gap-[1em]"
        >
          <dt class="shrink-0 text-muted">
            {{ fact.label }}
          </dt>

          <dd class="min-w-0 break-words text-end font-medium text-highlighted">
            {{ fact.value }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      v-if="payment.allocations.length > 0 || unusedMinor > 0"
      :class="narrow ? 'px-[1.5em]' : 'px-[2.6em]'"
    >
      <table class="w-full">
        <thead>
          <tr class="border-b-2 border-(--sheet-accent) text-highlighted">
            <th class="py-[0.5em] text-start font-semibold">
              {{ t("fees.receipt.paidFor") }}
            </th>

            <th class="py-[0.5em] text-end font-semibold">
              {{ t("fees.amount") }}
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="item in payment.allocations"
            :key="item.invoice_number"
            class="break-inside-avoid border-b border-default"
          >
            <td class="py-[0.6em] pe-[1em]">
              <span class="block font-medium text-highlighted">{{ item.title }}</span>

              <span class="block text-[0.9em] tabular-nums text-muted">{{ item.invoice_number }}</span>
            </td>

            <td class="py-[0.6em] text-end tabular-nums text-highlighted">
              {{ money(item.amount_minor) }}
            </td>
          </tr>

          <tr
            v-if="unusedMinor > 0"
            class="border-b border-default"
          >
            <td class="py-[0.6em] pe-[1em]">
              {{ t("fees.receipt.credit") }}
            </td>

            <td class="py-[0.6em] text-end tabular-nums text-highlighted">
              {{ money(unusedMinor) }}
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <p
      v-if="owedMinor !== null"
      class="flex items-baseline justify-between gap-[1em] py-[1em] font-semibold"
      :class="narrow ? 'px-[1.5em]' : 'px-[2.6em]'"
    >
      <span class="text-[1.15em] text-highlighted">{{ t("fees.receipt.owed") }}</span>

      <span
        class="text-[1.15em] tabular-nums"
        :style="{ color: colors.balance }"
      >{{ money(owedMinor) }}</span>
    </p>

    <footer
      class="mt-auto space-y-[1.6em] pt-[2.2em] pb-[1.8em]"
      :class="narrow ? 'px-[1.5em]' : 'px-[2.6em]'"
    >
      <p
        v-if="design.signature_label"
        class="ms-auto w-[15em] border-t border-inverted pt-[0.4em] text-center"
      >
        {{ design.signature_label }}
      </p>

      <p class="border-t border-default pt-[1em] text-center text-muted">
        {{ thanks }}
      </p>
    </footer>
  </article>
</template>
