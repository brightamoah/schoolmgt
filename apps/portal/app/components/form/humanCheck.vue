<script lang="ts" setup>
import type { HumanCheckAction } from "@athena/contracts";
import { until } from "@vueuse/core";

// Cloudflare Turnstile: Nuxt UI has nothing for this. Shows itself only when Cloudflare is in doubt, and not
// at all until the site key is set. Send `headers()` with the form's request.
type TurnstileOptions = {
  "sitekey": string;
  "action": HumanCheckAction;
  "appearance": "interaction-only";
  "size": "flexible" | "compact";
  "language": string;
  "theme": "light" | "dark";
  "callback": (token: string) => void;
  "expired-callback": () => void;
  "before-interactive-callback": () => void;
  "after-interactive-callback": () => void;
};
type Turnstile = {
  render: (element: HTMLElement, options: TurnstileOptions) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

const { action } = defineProps<{ action: HumanCheckAction }>();

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** How long a form waits for the check before it is sent without one, and refused with a clear message. */
const WAIT_MS = 20_000;
/** Longer once Cloudflare shows its checkbox, so people have time to tick it. */
const CHECKBOX_WAIT_MS = 120_000;
/** Cloudflare's `flexible` widget requires at least 300px; narrower mobile containers use `compact`. */
const FLEXIBLE_MIN_WIDTH = 300;

const siteKey = useRuntimeConfig().public.turnstileSiteKey;
const { locale } = useI18n();
const colorMode = useColorMode();
const box = useTemplateRef<HTMLElement>("box");

const token = ref<string>("");
const checkboxShown = ref<boolean>(false);
const compact = ref<boolean>(false);
let widget: string | undefined;
/** A token works once: the next request needs a new one. */
let used = false;
const turnstile = () => (window as { turnstile?: Turnstile }).turnstile;

function render() {
  if (!box.value || widget) return;
  const availableWidth = box.value.parentElement?.clientWidth || box.value.clientWidth || window.innerWidth;
  compact.value = availableWidth > 0 && availableWidth < FLEXIBLE_MIN_WIDTH;
  widget = turnstile()?.render(box.value, {
    "sitekey": siteKey,
    action,
    "appearance": "interaction-only",
    "size": compact.value
      ? "compact"
      : "flexible",
    "language": locale.value,
    "theme": colorMode.value === "dark"
      ? "dark"
      : "light",
    "callback": value => (token.value = value),
    "expired-callback": () => (token.value = ""),
    "before-interactive-callback": () => (checkboxShown.value = true),
    "after-interactive-callback": () => (checkboxShown.value = false),
  });
}

onMounted(() => {
  if (!siteKey) return;
  if (turnstile()) return render();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
  const script = existing ?? document.createElement("script");
  script.addEventListener("load", render, { once: true });
  if (existing) return;
  script.src = SCRIPT;
  script.async = true;
  document.head.append(script);
});
onBeforeUnmount(() => {
  if (widget) turnstile()?.remove(widget);
});

/** The proof for one request. A retry asks for a new one first. */
async function headers(): Promise<Record<string, string>> {
  if (!siteKey) return {};
  if (used && widget) {
    token.value = "";
    checkboxShown.value = false;
    turnstile()?.reset(widget);
  }
  await until(() => Boolean(token.value) || checkboxShown.value).toBe(true, { timeout: WAIT_MS });
  if (checkboxShown.value) await until(token).toBeTruthy({ timeout: CHECKBOX_WAIT_MS });
  used = Boolean(token.value);
  return token.value
    ? { "x-human-check": token.value }
    : {};
}
defineExpose({ headers });
</script>

<template>
  <div
    v-if="siteKey"
    class="flex w-full min-w-0 max-w-full overflow-hidden"
    :class="compact ? 'justify-center' : 'justify-start'"
  >
    <div
      ref="box"
      class="min-w-0 max-w-full"
      :class="compact ? 'w-auto' : 'w-full'"
    />
  </div>
</template>
