import type { SchoolLinkResponse } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { schoolAddressEnvelopeSchema } from "@athena/contracts";
import { getRequestURL } from "nuxt/server";

type SchoolLink = SchoolLinkResponse["data"];

const LINK_TTL_MS = 60_000;
const LINKS_MAX = 500;
const links = new Map<string, { link: SchoolLink; expiresAt: number }>();

/**
 * Finds a school by its short name, address or ID. Attempts are limited, so nobody can list the
 * schools by guessing; a school that was just found does not count, so a whole class can use one link.
 */
export async function findSchoolLink(event: RequestEvent, typed: string): Promise<SchoolLink> {
  const key = typed.trim().toLowerCase();
  const known = links.get(key);
  if (known && known.expiresAt > Date.now()) return known.link;

  await enforceRateLimit(event, "find-school");
  const { data } = await callService(
    event,
    "TENANT",
    `/internal/v1/tenants/search?school=${encodeURIComponent(key)}`,
    { method: "GET" },
    input => schoolAddressEnvelopeSchema.parse(input),
  );

  const link = {
    name: data.name,
    url: getTenantAppUrl(event, data),
  };
  if (links.size >= LINKS_MAX) links.clear();
  links.set(key, { link, expiresAt: Date.now() + LINK_TTL_MS });
  return link;
}

/** Where `?tid=` on the system's own address leads: the same page at that school. */
export async function schoolRedirect(event: RequestEvent, typed: string): Promise<Response> {
  const from = getRequestURL(event);
  const prefix = /^\/(?:fr|es)(?=\/|$)/.exec(from.pathname)?.[0] ?? "";
  let location: string;

  try {
    const to = new URL((await findSchoolLink(event, typed)).url);
    // Setting the path on a parsed address can never change its host.
    to.pathname = from.pathname === `${prefix}/find-school`
      ? `${prefix}/auth/login`
      : from.pathname;
    from.searchParams.delete("tid");
    to.search = from.searchParams.toString();
    location = to.href;
  }
  catch (error) {
    if ((error as { statusText?: string } | null)?.statusText !== "SCHOOL_NO_MATCH") throw error;
    location = `${prefix}/find-school?school=${encodeURIComponent(typed)}`;
  }

  return new Response(null, {
    status: 302,
    headers: { location, "cache-control": "no-store" },
  });
}
