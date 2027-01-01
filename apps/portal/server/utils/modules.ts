import type { Institution, ModuleKey } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { hasModule, moduleOfApi } from "@athena/contracts";
import { createError } from "nuxt/server";

function moduleOff(module: ModuleKey) {
  return createError({
    status: 403,
    statusText: "MODULE_OFF",
    message: "This part of the system is switched off for the school.",
    data: {
      params: { module },
    },
  });
}

/** Refuses a request for a school that does not use the part of the system this address belongs to. */
export function requireModuleHere(event: RequestEvent, institution: Institution): void {
  const module = moduleOfApi(event.url.pathname);
  if (module && !hasModule(institution, module)) throw moduleOff(module);
}

/**
 * Leaves only the schools that use this part of the system. The services hide every other school's records
 * (`school_scope` in the database), so a single invoice or assessment is closed too, without a check in each route.
 */
export async function limitToModuleSchools(event: RequestEvent, tenantId: string): Promise<void> {
  const module = moduleOfApi(event.url.pathname);
  const schools = requestSchools(event);
  if (!module) return;

  const all = await listTenantInstitutions(event, tenantId);
  const mine = all.filter(item => schools === null || schools.includes(item.id));
  const open = mine.filter(item => hasModule(item, module));
  if (open.length === mine.length) return;
  if (open.length === 0) throw moduleOff(module);
  event.context.schools = open.map(item => item.id);
}
