import {
  idParamsSchema,
  okResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Delete an education level",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `levels/${encodeId(id)}` },
    payload => okResponseSchema.parse(payload),
  );
});
