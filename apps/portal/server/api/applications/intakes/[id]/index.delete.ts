import { idParamsSchema, intakeListQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Delete an admission intake",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, intakeListQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "DELETE",
      path: `intakes/${encodeId(id)}`,
      query,
    },
    () => ({ ok: true as const }),
  );
});
