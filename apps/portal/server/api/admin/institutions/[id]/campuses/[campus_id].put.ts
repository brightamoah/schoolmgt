import { campusInputSchema, campusParamsSchema, campusResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Update a campus",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const { id, campus_id: campusId } = await getValidatedRouterParams(event, campusParamsSchema.parse);
  await requireInstitution(event, session.tenant.id, id);
  const input = await readValidatedBody(event, campusInputSchema.parse);

  const result = await callService(
    event,
    "TENANT",
    `/internal/v1/institutions/${encodeURIComponent(id)}/campuses/${encodeURIComponent(campusId)}`,
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id },
    },
    payload => campusResponseSchema.parse(payload),
  );
  forgetInstitutions(session.tenant.id);

  return result;
});
