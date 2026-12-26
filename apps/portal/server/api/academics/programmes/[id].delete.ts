import {
  idParamsSchema,
  okResponseSchema,
} from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `programmes/${encodeId(id)}` },
    payload => okResponseSchema.parse(payload),
  );
});
