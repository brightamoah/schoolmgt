import type { RequestEvent } from "nuxt/server";
import { describe, expect, it } from "vitest";
import { getCloudflareEnv } from "../server/utils/paths";

const env = {
  ACADEMIC: {
    fetch: () => {},
  },
};
function eventWith(runtime: unknown, context: Record<string, unknown> = {}) {
  return ({
    req: { runtime },
    context,
  }) as unknown as RequestEvent;
}

describe("cloudflare bindings", () => {
  it("reach the API calls a page makes while it renders", () => {
    const page = eventWith({
      cloudflare: { env },
    });
    expect(getCloudflareEnv(page)).toBe(env);

    // Nuxt gives the inner request a copy of the page's context, and nothing else.
    const inner = eventWith(undefined, { ...page.context });
    expect(getCloudflareEnv(inner)).toBe(env);
  });

  it("are not there in development", () => {
    expect(getCloudflareEnv(eventWith({ node: {} }))).toBeUndefined();
  });
});
