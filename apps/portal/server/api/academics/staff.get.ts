import {
  staffOptionListResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "List academic staff candidates",
  },
});

/** Active staff for the pickers that assign people. Identity re-checks the permission. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage", "schedule.manage", "organisation.manage", "audit.view");
  const query = new URLSearchParams({ tenant_id: session.tenant.id, session_id: session.sessionId });

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/people/staff?${query}`,
    { method: "GET" },
    payload => staffOptionListResponseSchema.parse(payload),
  );
});
