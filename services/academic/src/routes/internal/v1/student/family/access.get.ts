import { familySubjectStateResponseSchema, familySubjectWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findFamilySubject } from "../../../../../queries/student/family";
import { getDatabase } from "../../../../../utils/db";
import { studentErrors } from "../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Whether a guardian or learner has a portal account",
    operationId: "getFamilyAccess",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND or GUARDIAN_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, familySubjectWithTenantQuerySchema.parse);
  const subject = await withTenant(getDatabase(event), query.tenant_id, tx =>
    findFamilySubject(tx, query.tenant_id, query.subject_type, query.subject_id));
  if (!subject) {
    throw query.subject_type === "guardian"
      ? studentErrors.guardianNotFound()
      : studentErrors.learnerNotFound();
  }
  return familySubjectStateResponseSchema.parse({
    data: {
      name: `${subject.firstName} ${subject.lastName}`,
      user_id: subject.userId,
      institution_ids: subject.institutionIds,
    },
  });
});
