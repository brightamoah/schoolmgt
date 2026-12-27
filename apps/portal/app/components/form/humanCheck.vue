<script lang="ts" setup>
import { until } from "@vueuse/core";

// Cloudflare Turnstile: Nuxt UI has nothing for this. Shows itself only when Cloudflare is in doubt, and not
// at all until the site key is set. Send `headers()` with the form's request.
type TurnstileOptions = {
  "sitekey": string;
  "appearance": "interaction-only";
  "language": string;
  "theme": "light" | "dark";
  "callback": (token: string) => void;
  "expired-callback": () => void;
};
type Turnstile = {
  render: (element: HTMLElement, options: TurnstileOptions) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** How long a form waits for the check before it is sent without one, and refused with a clear message. */
const WAIT_MS = 10_000;

const siteKey = useRuntimeConfig().public.turnstileSiteKey;
const { locale } = useI18n();
const colorMode = useColorMode();
const box = useTemplateRef<HTMLElement>("box");

const token = ref<string>("");
let widget: string | undefined;
const turnstile = () => (window as { turnstile?: Turnstile }).turnstile;

function render() {
  if (!box.value || widget) return;
  widget = turnstile()?.render(box.value, {
    "sitekey": siteKey,
    "appearance": "interaction-only",
    "language": locale.value,
    "theme": colorMode.value === "dark"
      ? "dark"
      : "light",
    "callback": value => (token.value = value),
    "expired-callback": () => (token.value = ""),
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

/** The proof for one request; a token works once, so the next one is fetched right away. */
async function headers(): Promise<Record<string, string>> {
  if (!siteKey) return {};
  if (!token.value) await until(token).toBeTruthy({ timeout: WAIT_MS });
  const value = token.value;
  token.value = "";
  if (widget) turnstile()?.reset(widget);
  return value
    ? { "x-human-check": value }
    : {};
}
defineExpose({ headers });
</script>

<template>
  <div
    v-if="siteKey"
    ref="box"
  />
</template>
