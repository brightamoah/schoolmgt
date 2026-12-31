import { audienceQuerySchema, invitableGuardiansResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "List guardians eligible for portal invitations",
  },
});

/** Guardians of a class, some levels, the whole school or chosen learners, to invite together. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const query = await getValidatedQuery(event, audienceQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "family/invitable",
      query: {
        ...query,
        ids: query.ids?.join(","),
        page: String(query.page),
      },
    },
    payload => invitableGuardiansResponseSchema.parse(payload),
  );
});
