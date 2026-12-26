import { linkFamilyAccountRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { setFamilyAccount } from "../../../../../queries/student/family";
import { getDatabase } from "../../../../../utils/db";
import { isUniqueViolation, studentErrors } from "../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Link or unlink the account of a guardian or learner",
    operationId: "setFamilyAccess",
    responses: {
      200: { description: "Success" },
      409: { description: "ACCESS_ALREADY_LINKED" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, linkFamilyAccountRequestSchema.parse);
  try {
    const changed = await withTenant(getDatabase(event), input.tenant_id, tx =>
      setFamilyAccount(tx, input.tenant_id, input.subject_type, input.subject_id, input.user_id));
    if (!changed) throw studentErrors.accessAlreadyLinked();
  }
  catch (error) {
    // The account already belongs to another learner.
    if (isUniqueViolation(error)) throw studentErrors.accessAlreadyLinked();
    throw error;
  }
  return { ok: true as const };
});
