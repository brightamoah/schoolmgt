import type { HumanCheckAction } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { turnstileAnswerSchema } from "@athena/contracts";
import { createError, getRequestHeader, useRuntimeConfig } from "nuxt/server";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function refused() {
  return createError({
    status: 403,
    statusText: "HUMAN_CHECK_FAILED",
    message: "We could not confirm that you are a person. Reload the page and try again.",
  });
}

/**
 * Checks the Turnstile token of a public form. Off until both keys are set (hosting guide); once on, a
 * missing token, one made for another form or school address, or an unreachable Cloudflare refuses the
 * request. Development accepts any form and address, because Cloudflare's test keys name neither.
 */
export async function requireHumanCheck(event: RequestEvent, action: HumanCheckAction): Promise<void> {
  const config = useRuntimeConfig();
  const secret = config.turnstileSecretKey;
  if (!secret || !config.public.turnstileSiteKey) return;

  const token = getRequestHeader(event, "x-human-check");
  if (!token || token.length > 2048) throw refused();

  let accepted = false;
  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) throw new Error(`Turnstile answered ${response.status}`);

    const answer = turnstileAnswerSchema.parse(await response.json());

    accepted = answer.success && (import.meta.dev || (answer.action === action && answer.hostname === event.url.hostname));
  }
  catch (error) {
    console.error("[portal] Turnstile could not be asked", error);
  }
  if (!accepted) throw refused();
}
