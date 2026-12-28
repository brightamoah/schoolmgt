import { INTERNAL_TOKEN_HEADER } from "./internal";

type ServiceBinding = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
};

export type InternalPostOptions = {
  /** The Cloudflare service binding, when there is one. */
  binding: unknown;
  /** Used without a binding, such as in development. */
  baseUrl: string;
  token: string;
  path: string;
  body: unknown;
  timeoutMs?: number;
};

function isBinding(value: unknown): value is ServiceBinding {
  return typeof value === "object" && value !== null && typeof (value as ServiceBinding).fetch === "function";
}

/** Posts to another service's `/internal/**` route and returns its answer. Throws with the service's own message. */
export async function postToService({ binding, baseUrl, token, path, body, timeoutMs = 15_000 }: InternalPostOptions): Promise<unknown> {
  const init: RequestInit = {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [INTERNAL_TOKEN_HEADER]: token,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  };
  if (!isBinding(binding) && !baseUrl) throw new Error("No service URL or binding is configured.");
  const response = isBinding(binding)
    ? await binding.fetch(`https://service.internal${path}`, init)
    : await fetch(`${baseUrl}${path}`, init);
  const answer: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message = (answer as { message?: unknown } | null)?.message;
    throw new Error(typeof message === "string" && message
      ? message
      : `The service answered ${response.status}.`);
  }
  return answer;
}
