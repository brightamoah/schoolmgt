import { idParamsSchema, institutionIdQuerySchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Delete a teacher profile",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, institutionIdQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    {
      method: "DELETE",
      path: `teachers/${encodeId(id)}`,
      query: { institution_id: query.institution_id },
    },
    payload => okResponseSchema.parse(payload),
  );
});
