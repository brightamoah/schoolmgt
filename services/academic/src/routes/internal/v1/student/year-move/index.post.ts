import type { MoveYearResponse } from "@athena/contracts";
import { moveYearResponseSchema, moveYearWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { rethrowStudentUnique } from "../../../../../utils/errors";
import { moveClassToYear } from "../../../../../utils/yearMove";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Move a class to the next year",
    description:
      "Promotes, repeats or graduates learners of one class in one transaction: closes their enrolment on the last school day and enrols everyone who stays in a class of the new year.",
    operationId: "moveClassToYear",
    responses: {
      200: { description: "Learners moved" },
      404: { description: "CLASS_NOT_FOUND or YEAR_NOT_FOUND" },
      409: {
        description:
          "YEAR_NOT_FINISHED, LEARNERS_NOT_IN_CLASS, ALREADY_ENROLLED, LEARNER_NOT_ACTIVE, CLASS_FULL, CLASS_ARCHIVED or YEAR_CLOSED",
      },
      422: { description: "YEAR_ORDER" },
    },
  },
});

export default defineHandler(async (event): Promise<MoveYearResponse> => {
  const input = await readValidatedBody(event, moveYearWithTenantRequestSchema.parse);
  try {
    const result = await withTenant(getDatabase(event), input.tenant_id, tx => moveClassToYear(tx, input.tenant_id, input));
    return moveYearResponseSchema.parse({ data: result });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
