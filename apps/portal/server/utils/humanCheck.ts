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
 * missing token or an unreachable Cloudflare refuses the request.
 */
export async function requireHumanCheck(event: RequestEvent): Promise<void> {
  const secret = useRuntimeConfig().turnstileSecretKey;
  if (!secret) return;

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
    const answer = turnstileAnswerSchema.parse(await response.json());
    accepted = answer.success && (import.meta.dev || answer.hostname === event.url.hostname);
  }
  catch (error) {
    console.error("[portal] Turnstile could not be asked", error);
  }
  if (!accepted) throw refused();
}
