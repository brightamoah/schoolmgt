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
const modern = computed<boolean>(() => design.layout === "modern");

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
const statusColor = computed<string>(() => {
  if (cancelled.value) return "var(--ui-error)";
  if (invoice.state === "paid") return colors.value.paid;
  if (invoice.state === "overdue") return colors.value.balance;
  return accent.value;
});
</script>

<template>
  <!-- Modern design -->
  <article
    v-if="modern"
    class="sheet light flex flex-col bg-default text-default ring ring-default"
    :class="small ? 'text-[11px]' : 'text-[13px]'"
    :style="{ '--sheet-accent': accent }"
  >
    <div
      class="h-[0.45em] shrink-0 bg-(--sheet-accent)"
      aria-hidden="true"
    />

    <div class="flex flex-1 flex-col gap-[1.8em] px-[3.2em] pt-[2.6em] pb-[2.8em]">
      <header class="flex items-start justify-between gap-[2em]">
        <div class="flex min-w-0 items-center gap-[1.2em]">
          <img
            v-if="logo"
            :src="logo"
            alt=""
            class="max-h-[4.6em] max-w-[10em] shrink-0 object-contain"
            @error="failedLogo = logoUrl"
          >

          <div class="min-w-0">
            <p class="text-[1.6em] font-bold leading-tight tracking-tight text-highlighted">
              {{ institution.name }}
            </p>

            <p
              v-for="line in contact"
              :key="line"
              class="mt-[0.25em] text-[0.88em] leading-snug text-muted"
            >
              {{ line }}
            </p>
          </div>
        </div>

        <div class="shrink-0 text-end">
          <p class="text-[0.82em] font-semibold uppercase tracking-[0.14em] text-(--sheet-accent)">
            {{ heading }}
          </p>

          <h1 class="mt-[0.15em] text-[1.4em] font-bold leading-tight tracking-tight tabular-nums text-highlighted">
            {{ invoice.invoice_number }}
          </h1>

          <p
            class="mt-[0.45em] inline-block rounded-[0.35em] border border-default bg-muted/60 px-[0.7em] py-[0.2em] text-[0.8em] font-semibold uppercase tracking-[0.08em]"
            :style="{ color: statusColor }"
          >
            {{ t(`fees.states.${invoice.state}`) }}
          </p>
        </div>
      </header>

      <p
        v-if="cancelled"
        class="rounded-[0.5em] border border-error bg-error/10 py-[0.55em] text-center text-[1.05em] font-semibold text-error"
      >
        {{ t("fees.states.cancelled") }}
      </p>

      <section class="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] rounded-[0.6em] border border-default bg-muted/45">
        <div class="min-w-0 p-[1.3em]">
          <p class="text-[0.78em] font-semibold uppercase tracking-[0.1em] text-muted">
            {{ t("fees.document.billTo") }}
          </p>

          <p class="mt-[0.25em] text-[1.35em] font-bold leading-snug tracking-tight text-highlighted">
            {{ invoice.learner.name }}
          </p>

          <dl class="mt-[0.65em] flex flex-wrap gap-x-[1.6em] gap-y-[0.35em]">
            <div
              v-for="fact in learnerFacts"
              :key="fact.label"
              class="min-w-0"
            >
              <dt class="text-[0.76em] font-medium uppercase tracking-[0.06em] text-muted">
                {{ fact.label }}
              </dt>

              <dd class="text-[0.96em] font-semibold tabular-nums text-highlighted">
                {{ fact.value }}
              </dd>
            </div>
          </dl>
        </div>

        <div class="flex flex-col justify-between gap-[0.8em] border-s border-default p-[1.3em]">
          <dl class="space-y-[0.4em]">
            <div
              v-for="fact in facts"
              :key="fact.label"
              class="flex items-baseline justify-between gap-[1.2em]"
            >
              <dt class="text-[0.88em] text-muted">
                {{ fact.label }}
              </dt>

              <dd class="font-semibold tabular-nums text-highlighted">
                {{ fact.value }}
              </dd>
            </div>
          </dl>

          <div
            v-if="!cancelled"
            class="border-t border-default pt-[0.7em]"
          >
            <p class="text-[0.76em] font-semibold uppercase tracking-[0.08em] text-muted">
              {{ showBalance ? t("fees.document.balance") : t("fees.total") }}
            </p>

            <p
              class="mt-[0.1em] text-[1.45em] font-bold leading-tight tabular-nums"
              :style="showBalance ? { color: colors.balance } : undefined"
              :class="showBalance ? '' : 'text-highlighted'"
            >
              {{ money(showBalance ? invoice.balance_minor : invoice.total_minor) }}
            </p>
          </div>
        </div>
      </section>

      <div class="overflow-hidden rounded-[0.6em] border border-default">
        <table class="w-full border-collapse">
          <thead>
            <tr class="border-b border-default bg-muted/70">
              <th class="px-[1.2em] py-[0.75em] text-start text-[0.85em] font-semibold uppercase tracking-[0.08em] text-highlighted">
                {{ invoice.title }}
              </th>

              <th class="px-[1.2em] py-[0.75em] text-end text-[0.85em] font-semibold uppercase tracking-[0.08em] text-muted">
                {{ t("fees.amount") }}
              </th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="line in invoice.lines"
              :key="line.id"
              class="break-inside-avoid border-b border-default last:border-b-0 even:bg-muted/25"
            >
              <td class="px-[1.2em] py-[0.75em]">
                {{ line.description }}
              </td>

              <td class="px-[1.2em] py-[0.75em] text-end font-medium tabular-nums text-highlighted">
                {{ line.kind === "discount" ? "−" : "" }}{{ money(line.amount_minor) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div
        class="grid break-inside-avoid items-start gap-[1.8em]"
        :class="design.payment_instructions ? 'grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : 'grid-cols-1'"
      >
        <section
          v-if="design.payment_instructions"
          class="rounded-[0.6em] border border-default bg-muted/35 p-[1.2em]"
        >
          <h2 class="text-[0.8em] font-semibold uppercase tracking-[0.1em] text-highlighted">
            {{ t("fees.document.howToPay") }}
          </h2>

          <p class="mt-[0.45em] whitespace-pre-line break-words text-[0.94em] leading-relaxed text-default">
            {{ design.payment_instructions }}
          </p>
        </section>

        <dl
          class="overflow-hidden rounded-[0.6em] border border-default"
          :class="design.payment_instructions ? '' : 'ms-auto w-[52%]'"
        >
          <div class="space-y-[0.55em] px-[1.2em] py-[1em]">
            <div
              class="flex justify-between gap-[1em]"
              :class="showBalance ? 'font-medium' : 'text-[1.35em] font-bold text-highlighted'"
            >
              <dt>{{ t("fees.total") }}</dt>

              <dd class="font-semibold tabular-nums text-highlighted">
                {{ money(invoice.total_minor) }}
              </dd>
            </div>

            <div
              v-if="showBalance"
              class="flex justify-between gap-[1em] font-medium"
            >
              <dt>{{ t("fees.document.paid") }}</dt>

              <dd
                class="font-semibold tabular-nums"
                :style="{ color: colors.paid }"
              >
                {{ money(invoice.paid_minor) }}
              </dd>
            </div>
          </div>

          <div
            v-if="showBalance"
            class="flex items-baseline justify-between gap-[1em] border-t-2 border-(--sheet-accent) bg-muted/55 px-[1.2em] py-[0.9em]"
          >
            <dt class="text-[1.05em] font-semibold text-highlighted">
              {{ t("fees.document.balance") }}
            </dt>

            <dd
              class="text-[1.35em] font-bold tabular-nums"
              :style="{ color: colors.balance }"
            >
              {{ money(invoice.balance_minor) }}
            </dd>
          </div>
        </dl>
      </div>

      <p
        v-if="design.signature_label"
        class="ms-auto mt-[2em] w-[16em] break-inside-avoid border-t border-inverted pt-[0.45em] text-center text-[0.92em] text-muted"
      >
        {{ design.signature_label }}
      </p>

      <footer
        v-if="design.footer_note"
        class="mt-auto whitespace-pre-line break-words border-t border-default pt-[1em] text-center text-[0.88em] text-muted"
      >
        {{ design.footer_note }}
      </footer>
    </div>
  </article>

  <!-- Original classic / banner / centered designs -->
  <article
    v-else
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
