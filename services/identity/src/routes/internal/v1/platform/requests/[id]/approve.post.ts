import type { PlatformSchoolChangedResponse } from "@athena/contracts";
import { approveSchoolRequestWithSessionSchema, idParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { decideSchoolRequest } from "../../../../../../queries/platform/schoolRequests";
import { recordConsoleEvent, requireOperator } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { provisionSchool } from "../../../../../../utils/platform";
import { requestDecided } from "../../../../../../utils/schoolRequests";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Approve a request and create the school",
    description: "Uses the details sent here, which may correct the request. Both are saved together or not at all.",
    operationId: "approveSchoolRequest",
    responses: {
      200: { description: "Created; `invitation_sent` says whether the email left" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      409: { description: "SCHOOL_REQUEST_DECIDED, SCHOOL_SLUG_TAKEN or SCHOOL_ADDRESS_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<PlatformSchoolChangedResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, approveSchoolRequestWithSessionSchema.parse);
  const db = getDatabase(event);
  const operator = await requireOperator(db, input.session_id);

  return provisionSchool(event, db, { school: input, operator }, async (tx, schoolId) => {
    const decided = await decideSchoolRequest(tx, id, {
      status: "approved",
      decidedByOperatorId: operator.id,
      decidedByName: operator.name,
      schoolId,
    });
    if (!decided) throw requestDecided();
    await recordConsoleEvent(event, tx, "request_approved", operator, input.name);
  });
});
