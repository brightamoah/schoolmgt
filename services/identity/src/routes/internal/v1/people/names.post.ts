import { memberNamesRequestSchema, memberNamesResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listMemberNames } from "../../../../queries/identity/memberships";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Names of members by id",
    operationId: "listMemberNames",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, memberNamesRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    listMemberNames(tx, input.tenant_id, input.user_ids));
  return memberNamesResponseSchema.parse({ data });
});
