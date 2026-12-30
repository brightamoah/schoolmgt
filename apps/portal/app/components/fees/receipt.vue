<script lang="ts" setup>
import type { Institution, InvoiceDesign, Payment } from "@athena/contracts";
import { amountColors, DEFAULT_INVOICE_DESIGN } from "@athena/contracts";

/**
 * One receipt on half a page (A5), in the colours, logo and contact details of the school's invoices. Always light:
 * it is meant to be printed. No shadows, gradients or rotated parts, which the PDF does not draw.
 */
const { payment, institution, design = DEFAULT_INVOICE_DESIGN, owedMinor = null } = defineProps<{
  payment: Payment;
  institution: Institution;
  design?: InvoiceDesign;
  /** What the learner owes now; left out when several receipts are printed together. */
  owedMinor?: number | null;
}>();

const { t, locale } = useI18n();
const { logoUrl, primaryColor } = useTenant();
const money = useMoney(() => payment.currency);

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
const unusedMinor = computed<number>(() =>
  payment.amount_minor - payment.allocations.reduce((sum, item) => sum + item.amount_minor, 0));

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

const DASHES = 42;
</script>

<template>
  <article
    class="sheet print-sheet light flex flex-col bg-default text-[12px] text-default ring ring-default"
    :style="{ '--sheet-accent': accent }"
  >
    <header
      class="flex items-center justify-between gap-[2em] bg-(--sheet-accent) px-[2.6em] py-[1.8em]"
      :class="onAccent"
    >
      <div class="flex min-w-0 items-center gap-[1.1em]">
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

      <div class="shrink-0 text-end">
        <h1 class="text-[1.45em] font-semibold leading-tight tracking-tight">
          {{ t("fees.receipt.title") }}
        </h1>

        <p class="mt-[0.2em] tabular-nums">
          {{ payment.receipt_number }}
        </p>
      </div>
    </header>

    <div
      v-if="reversed"
      class="mx-[2.6em] mt-[1.8em] border-2 border-error px-[1em] py-[0.6em] text-center text-error"
    >
      <p class="text-[1.2em] font-semibold">
        {{ t("fees.receipt.reversed") }}
      </p>

      <p v-if="payment.reversal_reason">
        {{ payment.reversal_reason }}
      </p>
    </div>

    <section class="px-[2.6em] py-[2em] text-center">
      <p class="text-muted">
        {{ t("fees.receipt.amount") }}
      </p>

      <p
        class="text-[3.2em] font-semibold leading-tight tracking-tight tabular-nums"
        :class="reversed ? 'text-muted line-through' : ''"
        :style="reversed ? undefined : { color: colors.paid }"
      >
        {{ money(payment.amount_minor) }}
      </p>
    </section>

    <!-- The tear line. Small blocks, because the PDF draws dashed borders as a solid line. -->
    <div
      class="mx-[2.6em] flex justify-between"
      aria-hidden="true"
    >
      <span
        v-for="dash in DASHES"
        :key="dash"
        class="h-px w-[0.6em] bg-inverted/40"
      />
    </div>

    <section class="grid grid-cols-2 gap-[2.4em] px-[2.6em] py-[1.8em]">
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

          <dd class="min-w-0 text-end font-medium break-words text-highlighted">
            {{ fact.value }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      v-if="payment.allocations.length > 0 || unusedMinor > 0"
      class="px-[2.6em]"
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
      class="flex items-baseline justify-between gap-[1em] px-[2.6em] py-[1em] font-semibold"
    >
      <span class="text-[1.2em] text-highlighted">{{ t("fees.receipt.owed") }}</span>

      <span
        class="text-[1.2em] tabular-nums"
        :style="{ color: colors.balance }"
      >{{ money(owedMinor) }}</span>
    </p>

    <footer class="mt-auto space-y-[1.6em] px-[2.6em] pt-[2.4em] pb-[2em]">
      <p
        v-if="design.signature_label"
        class="ms-auto w-[15em] border-t border-inverted pt-[0.4em] text-center"
      >
        {{ design.signature_label }}
      </p>

      <p class="border-t border-default pt-[1em] text-center text-muted">
        {{ t("fees.receipt.thanks") }}
      </p>
    </footer>
  </article>
</template>
