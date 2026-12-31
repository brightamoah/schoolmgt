import {
  classGroupInputSchema,
  classGroupResponseSchema,
  idParamsSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Update a class",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, classGroupInputSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: `classes/${encodeId(id)}`, body: input },
    payload => classGroupResponseSchema.parse(payload),
  );
});
