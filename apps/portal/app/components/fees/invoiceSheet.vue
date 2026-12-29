<script lang="ts" setup>
import type { Institution, InvoiceDesign, InvoiceDetail } from "@athena/contracts";
import { amountColors } from "@athena/contracts";

/**
 * One invoice on paper, drawn with the school's design. Always light: it is meant to be printed. The PDF in
 * emails follows it (`services/notification/src/utils/pdf/invoice.ts`): change both together.
 */
const { invoice, institution, design } = defineProps<{
  invoice: InvoiceDetail;
  institution: Institution;
  design: InvoiceDesign;
}>();

const { t, locale } = useI18n();
const { logoUrl, primaryColor } = useTenant();
const money = useMoney(() => invoice.currency);

const accent = computed<string>(() => design.accent_color ?? "var(--ui-primary)");
const darkOnAccent = computed<boolean>(() => needsDarkText(design.accent_color ?? primarySwatch(primaryColor.value)));
const small = computed<boolean>(() => design.paper_size === "a5");

const heading = computed<string>(() => design.heading || t("fees.document.heading"));
const failedLogo = ref<string | null>(null);
const logo = computed<string | null>(() =>
  design.show_logo && logoUrl.value !== failedLogo.value
    ? logoUrl.value
    : null);

const contact = computed<string[]>(() =>
  design.show_contact
    ? schoolContactLines(institution)
    : []);

const learnerFacts = computed(() => [
  {
    label: t("fees.document.class"),
    value: invoice.learner.class_name,
  },
  {
    label: t("fees.document.admission"),
    value: invoice.learner.admission_number,
  },
].filter(fact => fact.value));
const facts = computed(() => [
  {
    label: t("fees.document.issued"),
    value: formatDay(invoice.issued_on, locale.value),
  },
  {
    label: t("fees.document.due"),
    value: formatDay(invoice.due_on, locale.value),
  },
]);

const cancelled = computed<boolean>(() => invoice.state === "cancelled");
const colors = computed(() => amountColors(design, invoice.balance_minor));
const showBalance = computed<boolean>(() => design.show_balance && !cancelled.value);
</script>

<template>
  <article
    class="sheet light flex flex-col gap-[2em] bg-default p-[3.6em] text-default ring ring-default"
    :class="small ? 'text-[11px]' : 'text-[13px]'"
    :style="{ '--sheet-accent': accent }"
  >
    <header
      class="flex gap-[2em]"
      :class="{
        'items-start justify-between border-b-2 border-(--sheet-accent) pb-[1.6em]': design.layout === 'classic',
        'items-center justify-between bg-(--sheet-accent) p-[1.8em]': design.layout === 'banner',
        'flex-col items-center gap-[0.8em]! border-b border-default pb-[1.6em] text-center': design.layout === 'centered',
      }"
    >
      <div
        class="flex min-w-0 gap-[1.2em]"
        :class="design.layout === 'centered' ? 'flex-col items-center' : 'items-center'"
      >
        <img
          v-if="logo"
          :src="logo"
          alt=""
          class="max-h-[5em] max-w-[11em] shrink-0 object-contain"
          :class="design.layout === 'banner' ? 'box-content bg-default p-[0.5em]' : ''"
          @error="failedLogo = logoUrl"
        >

        <div
          class="min-w-0"
          :class="design.layout === 'banner' ? (darkOnAccent ? 'text-highlighted' : 'text-inverted') : ''"
        >
          <p
            class="text-[1.7em] font-semibold leading-tight tracking-tight"
            :class="design.layout === 'banner' ? '' : 'text-highlighted'"
          >
            {{ institution.name }}
          </p>

          <p
            v-for="line in contact"
            :key="line"
            class="mt-[0.3em] text-[0.9em] leading-snug"
            :class="design.layout === 'banner' ? '' : 'text-muted'"
          >
            {{ line }}
          </p>
        </div>
      </div>

      <div
        class="shrink-0"
        :class="[
          design.layout === 'centered' ? '' : 'text-end',
          design.layout === 'banner' ? (darkOnAccent ? 'text-highlighted' : 'text-inverted') : '',
        ]"
      >
        <h1
          class="font-semibold leading-tight tracking-tight"
          :class="[
            design.layout === 'centered' ? 'text-[1.4em]' : 'text-[1.7em]',
            design.layout === 'banner' ? '' : 'text-highlighted',
          ]"
        >
          {{ heading }}
        </h1>

        <p
          class="mt-[0.2em] tabular-nums"
          :class="design.layout === 'banner' ? '' : 'text-muted'"
        >
          {{ invoice.invoice_number }}
        </p>
      </div>
    </header>

    <p
      v-if="cancelled"
      class="border-2 border-error py-[0.4em] text-center text-[1.2em] font-semibold text-error"
    >
      {{ t("fees.states.cancelled") }}
    </p>

    <div class="flex items-start justify-between gap-[2em]">
      <div class="min-w-0">
        <p class="text-[0.9em] text-muted">
          {{ t("fees.document.billTo") }}
        </p>

        <p class="text-[1.5em] font-semibold leading-snug tracking-tight text-highlighted">
          {{ invoice.learner.name }}
        </p>

        <p
          v-for="fact in learnerFacts"
          :key="fact.label"
          class="mt-[0.2em]"
        >
          <span class="text-muted">{{ fact.label }}</span>

          <span class="ms-[0.5em] font-semibold text-highlighted">{{ fact.value }}</span>
        </p>
      </div>

      <dl class="shrink-0 space-y-[0.3em]">
        <div
          v-for="fact in facts"
          :key="fact.label"
          class="flex justify-between gap-[2em]"
        >
          <dt class="text-muted">
            {{ fact.label }}
          </dt>

          <dd class="font-semibold tabular-nums text-highlighted">
            {{ fact.value }}
          </dd>
        </div>
      </dl>
    </div>

    <table class="w-full">
      <thead>
        <tr class="border-b-2 border-(--sheet-accent) text-highlighted">
          <th class="py-[0.6em] text-start text-[1.1em] font-semibold">
            {{ invoice.title }}
          </th>

          <th class="py-[0.6em] text-end text-[1.1em] font-semibold">
            {{ t("fees.amount") }}
          </th>
        </tr>
      </thead>

      <tbody>
        <tr
          v-for="line in invoice.lines"
          :key="line.id"
          class="break-inside-avoid border-b border-default"
        >
          <td class="py-[0.65em] pe-[1em]">
            {{ line.description }}
          </td>

          <td class="py-[0.65em] text-end tabular-nums text-highlighted">
            {{ line.kind === "discount" ? "−" : "" }}{{ money(line.amount_minor) }}
          </td>
        </tr>
      </tbody>
    </table>

    <dl class="ms-auto w-[55%] break-inside-avoid space-y-[0.5em]">
      <div
        class="flex justify-between gap-[1em]"
        :class="showBalance ? 'font-semibold' : 'text-[1.5em] font-semibold text-highlighted'"
      >
        <dt>{{ t("fees.total") }}</dt>

        <dd class="tabular-nums text-highlighted">
          {{ money(invoice.total_minor) }}
        </dd>
      </div>

      <template v-if="showBalance">
        <div class="flex justify-between gap-[1em] font-semibold">
          <dt>{{ t("fees.document.paid") }}</dt>

          <dd
            class="tabular-nums"
            :style="{ color: colors.paid }"
          >
            {{ money(invoice.paid_minor) }}
          </dd>
        </div>

        <div class="border-t-2 border-(--sheet-accent) pt-[0.6em]">
          <div class="flex justify-between gap-[1em] text-[1.35em] font-semibold">
            <dt>{{ t("fees.document.balance") }}</dt>

            <dd
              class="tabular-nums"
              :style="{ color: colors.balance }"
            >
              {{ money(invoice.balance_minor) }}
            </dd>
          </div>
        </div>
      </template>
    </dl>

    <section
      v-if="design.payment_instructions"
      class="break-inside-avoid"
    >
      <h2 class="text-[1.1em] font-semibold text-highlighted">
        {{ t("fees.document.howToPay") }}
      </h2>

      <p class="mt-[0.3em] whitespace-pre-line break-words">
        {{ design.payment_instructions }}
      </p>
    </section>

    <p
      v-if="design.signature_label"
      class="ms-auto mt-[2.5em] w-[16em] break-inside-avoid border-t border-inverted pt-[0.4em] text-center"
    >
      {{ design.signature_label }}
    </p>

    <footer
      v-if="design.footer_note"
      class="mt-auto whitespace-pre-line break-words border-t border-default pt-[1em] text-center text-[0.9em] text-muted"
    >
      {{ design.footer_note }}
    </footer>
  </article>
</template>
