import { savedRegisterResponseSchema, saveRegisterWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { loadAbsenceNotices } from "../../../../utils/absences";
import { actorFrom, saveClassRegister } from "../../../../utils/attendance";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Save a class register",
    description:
      "Saves marks for one register in one transaction. The client sends the version it loaded; submitting needs a mark for every learner; changing a submitted mark needs correction_reason and is kept as a correction.",
    operationId: "saveClassRegister",
    responses: {
      200: { description: "Saved register" },
      403: { description: "NOT_CLASS_TEACHER or REGISTER_WINDOW_PASSED" },
      404: { description: "CLASS_NOT_FOUND" },
      409: { description: "REGISTER_CHANGED, YEAR_CLOSED or CLASS_ARCHIVED" },
      422: {
        description:
          "REGISTER_DATE_IN_FUTURE, NOT_A_SCHOOL_DAY, REGISTER_ON_HOLIDAY, REGISTER_BETWEEN_TERMS, DATE_OUTSIDE_YEAR, INVALID_SESSION, LEARNER_NOT_IN_CLASS, REGISTER_INCOMPLETE or CORRECTION_REASON_REQUIRED",
      },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveRegisterWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const result = await withTenant(db, input.tenant_id, async (tx) => {
    const { register, absentIds } = await saveClassRegister(
      tx,
      input.tenant_id,
      {
        institutionId: input.institution_id,
        classGroupId: input.class_group_id,
        date: input.date,
        session: input.session,
        version: input.version,
        submit: input.submit,
        correctionReason: input.correction_reason,
        marks: input.marks,
      },
      actorFrom(input),
      input.today,
    );
    return { data: register, notices: await loadAbsenceNotices(tx, input.tenant_id, absentIds) };
  });
  return savedRegisterResponseSchema.parse(result);
});
