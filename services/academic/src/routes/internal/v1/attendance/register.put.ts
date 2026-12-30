import { savedRegisterResponseSchema, saveRegisterWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { loadAbsenceNotices } from "../../../../utils/absences";
import { actorFrom, loadClassRegister, saveClassRegister } from "../../../../utils/attendance";
import { claimChange } from "../../../../utils/changes";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Save a class register",
    description:
      "Saves marks for one register in one transaction. The client sends the version it loaded; submitting needs a mark for every learner; changing a submitted mark needs correction_reason and is kept as a correction. A device sends `change`: the same change twice is saved once.",
    operationId: "saveClassRegister",
    responses: {
      200: { description: "Saved register" },
      403: { description: "NOT_CLASS_TEACHER or REGISTER_WINDOW_PASSED" },
      404: { description: "CLASS_NOT_FOUND" },
      409: { description: "REGISTER_CHANGED, YEAR_CLOSED, CLASS_ARCHIVED or CHANGE_ID_USED" },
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
  const actor = actorFrom(input);
  const target = `${input.class_group_id}:${input.date}:${input.session}`;
  const result = await withTenant(db, input.tenant_id, async (tx) => {
    if (input.change && !await claimChange(tx, input.tenant_id, "attendance_register", input.change, { userId: actor.userId, target })) {
      const register = await loadClassRegister(
        tx,
        input.tenant_id,
        {
          institutionId: input.institution_id,
          classGroupId: input.class_group_id,
          date: input.date,
          session: input.session,
        },
        actor,
        input.today,
      );
      return { data: register, notices: [], repeated: true };
    }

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
      actor,
      input.today,
    );
    return {
      data: register,
      notices: await loadAbsenceNotices(tx, input.tenant_id, absentIds),
      repeated: false,
    };
  });
  return savedRegisterResponseSchema.parse(result);
});
