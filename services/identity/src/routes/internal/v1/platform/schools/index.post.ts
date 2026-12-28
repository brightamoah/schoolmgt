import type { PlatformSchoolChangedResponse } from "@athena/contracts";
import { createSchoolWithSessionRequestSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { recordConsoleEvent, requireOperator } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { provisionSchool } from "../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "Create a school",
    description:
      "Creates the school, its address and an invitation for its first administrator in one "
      + "transaction, then emails the invitation.",
    operationId: "createSchool",
    responses: {
      200: { description: "Created; `invitation_sent` says whether the email left" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      409: { description: "SCHOOL_SLUG_TAKEN or SCHOOL_ADDRESS_TAKEN" },
      503: { description: "SCHOOL_ADDRESS_NOT_SET" },
    },
  },
});

export default defineHandler(async (event): Promise<PlatformSchoolChangedResponse> => {
  const input = await readValidatedBody(event, createSchoolWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const operator = await requireOperator(db, input.session_id);
  return provisionSchool(event, db, { school: input, operator }, async (tx) => {
    await recordConsoleEvent(event, tx, "school_created", operator, input.name);
  });
});
