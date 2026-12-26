import type { ImportLearnersResponse } from "@athena/contracts";
import { importLearnersResponseSchema, importLearnersWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowStudentUnique } from "../../../../../../utils/errors";
import { importLearners } from "../../../../../../utils/learnerImport";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Import learners",
    description:
      "Adds up to 50 learners with their guardians and classes in one transaction (all or none). Guardians with the same phone number and name are shared. Learners already here with the same admission number get the details that changed; empty cells leave theirs alone.",
    operationId: "importLearners",
    responses: {
      201: { description: "Learners added" },
      409: { description: "IMPORT_ROWS_BLOCKED, ADMISSION_NUMBER_TAKEN or ADMISSION_NUMBER_UNAVAILABLE" },
    },
  },
});

export default defineHandler(async (event): Promise<ImportLearnersResponse> => {
  const input = await readValidatedBody(event, importLearnersWithTenantRequestSchema.parse);
  try {
    const data = await withTenant(getDatabase(event), input.tenant_id, tx => importLearners(tx, input));
    event.res.status = 201;
    return importLearnersResponseSchema.parse({
      data,
    });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
