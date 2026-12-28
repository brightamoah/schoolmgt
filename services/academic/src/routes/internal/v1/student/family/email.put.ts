import { correctGuardianEmailRequestSchema, okResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { correctGuardianEmail } from "../../../../../queries/student/family";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Correct a wrong address on a guardian",
    operationId: "correctGuardianEmail",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, correctGuardianEmailRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, tx =>
    correctGuardianEmail(tx, input.tenant_id, input.guardian_id, input.from, input.to));
  return okResponseSchema.parse({ ok: true });
});
