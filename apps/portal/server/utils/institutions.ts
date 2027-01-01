import type { Institution } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { institutionListResponseSchema } from "@athena/contracts";
import { createError } from "nuxt/server";

const INSTITUTION_CACHE_TTL_MS = 60_000;
const INSTITUTION_CACHE_MAX_ENTRIES = 1_000;
const institutionCache = new Map<string, { institutions: Institution[]; expiresAt: number }>();

/** Drop the cached list after a create or update so the next request sees the change. */
export function forgetInstitutions(tenantId: string): void {
  institutionCache.delete(tenantId);
}

/** Every institution of the tenant (with campuses), cached briefly per isolate. */
export async function listTenantInstitutions(event: RequestEvent, tenantId: string): Promise<Institution[]> {
  const cached = institutionCache.get(tenantId);
  if (cached && cached.expiresAt > Date.now()) return cached.institutions;

  const query = new URLSearchParams({ tenant_id: tenantId });
  const payload = await callService(
    event,
    "TENANT",
    `/internal/v1/institutions?${query}`,
    { method: "GET" },
    input => institutionListResponseSchema.parse(input),
  );

  if (institutionCache.size >= INSTITUTION_CACHE_MAX_ENTRIES) institutionCache.clear();
  institutionCache.set(tenantId, {
    institutions: payload.data,
    expiresAt: Date.now() + INSTITUTION_CACHE_TTL_MS,
  });
  return payload.data;
}

/**
 * Institution ids arrive from the browser: confirm the institution belongs to the signed-in
 * tenant, and is one of the schools of this person, before any academic call uses it.
 */
export async function requireInstitution(
  event: RequestEvent,
  tenantId: string,
  institutionId: string,
): Promise<Institution> {
  const find = async () => (await listTenantInstitutions(event, tenantId)).find(item => item.id === institutionId);
  let institution = await find();
  if (!institution) {
    // A school that was just created is unknown to the other copies of the portal.
    forgetInstitutions(tenantId);
    institution = await find();
  }

  if (institution && event.context.schoolPermissions?.[institution.id] && !mayUseSchool(event, institution.id)) {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have access to this in that school.",
    });
  }

  // The same answer as for a school that does not exist.
  if (!institution || !mayUseSchool(event, institution.id)) {
    throw createError({
      status: 404,
      statusText: "INSTITUTION_NOT_FOUND",
      message: "That school could not be found.",
    });
  }

  requireModuleHere(event, institution);
  event.context.schoolHere = institution.id;
  return institution;
}
