<script lang="ts" setup>
const { password } = defineProps<{
  password: string;
}>();

type StrengthColor = "neutral" | "error" | "warning" | "success";

const { t } = useI18n();

// Only the length rule is enforced by the server; the others are guidance for a stronger password.
const checks = computed(() => [
  {
    key: "length",
    met: password.length >= 12,
    label: t("form.password.rules.length"),
  },
  {
    key: "case",
    met: /[a-z]/.test(password) && /[A-Z]/.test(password),
    label: t("form.password.rules.case"),
  },
  {
    key: "number",
    met: /\d/.test(password),
    label: t("form.password.rules.number"),
  },
  {
    key: "symbol",
    met: /[^A-Z0-9]/i.test(password),
    label: t("form.password.rules.symbol"),
  },
]);

const score = computed<number>(() => checks.value.filter(check => check.met).length);

const color = computed<StrengthColor>(() => {
  if (!password) {
    return "neutral";
  }
  if (!checks.value[0]?.met || score.value <= 1) {
    return "error";
  }
  return score.value < 4
    ? "warning"
    : "success";
});

const label = computed<string>(() => {
  if (!password) {
    return t("form.password.strength.empty");
  }
  return {
    neutral: t("form.password.strength.empty"),
    error: t("form.password.strength.weak"),
    warning: t("form.password.strength.fair"),
    success: t("form.password.strength.strong"),
  }[color.value];
});
</script>

<template>
  <div
    v-auto-animate
    class="space-y-2.5"
  >
    <div
      v-if="password"
      class="flex items-center gap-3"
    >
      <UProgress
        :model-value="score"
        :max="4"
        :color="color"
        size="sm"
        class="flex-1"
        :aria-label="label"
      />

      <span
        class="w-14 text-right text-xs font-medium tabular-nums transition-colors"
        :class="{
          'text-dimmed': color === 'neutral',
          'text-error': color === 'error',
          'text-warning': color === 'warning',
          'text-success': color === 'success',
        }"
      >
        {{ label }}
      </span>
    </div>

    <ul class="grid gap-1.5 text-xs sm:grid-cols-2">
      <li
        v-for="check in checks"
        :key="check.key"
        class="flex items-center gap-1.5 transition-colors duration-300"
        :class="check.met ? 'text-highlighted' : 'text-muted'"
      >
        <UIcon
          :name="check.met ? 'i-lucide-circle-check' : 'i-lucide-circle'"
          class="size-3.5 shrink-0 transition-colors duration-300"
          :class="check.met ? 'text-success' : 'text-dimmed'"
        />

        <span>{{ check.label }}</span>
      </li>
    </ul>
  </div>
</template>
