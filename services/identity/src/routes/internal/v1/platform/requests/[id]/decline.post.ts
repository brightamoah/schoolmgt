import { declineSchoolRequestWithSessionSchema, idParamsSchema, schoolRequestDeclinedResponseSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { decideSchoolRequest } from "../../../../../../queries/platform/schoolRequests";
import { recordConsoleEvent, requireOperator, systemMail } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { sendAuthMail } from "../../../../../../utils/notify";
import { requestDecided, toSchoolRequest } from "../../../../../../utils/schoolRequests";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Decline a request, with a reason that is emailed",
    operationId: "declineSchoolRequest",
    responses: {
      200: { description: "Declined" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      409: { description: "SCHOOL_REQUEST_DECIDED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, declineSchoolRequestWithSessionSchema.parse);
  const db = getDatabase(event);
  const operator = await requireOperator(db, input.session_id);

  const request = await withConsole(db, async (tx) => {
    const decided = await decideSchoolRequest(tx, id, {
      status: "declined",
      decidedByOperatorId: operator.id,
      decidedByName: operator.name,
      declineReason: input.reason,
    });
    if (!decided) throw requestDecided();
    await recordConsoleEvent(event, tx, "request_declined", operator, decided.name);
    return decided;
  });

  sendAuthMail(event, systemMail(request.adminEmail, request.adminName, {
    heading: "About your request",
    message: `We looked at the request for ${request.name} to join Athena and cannot accept it now.\n\n${input.reason}`,
    footnote: "You receive this because you asked for a school on Athena.",
  }));
  return schoolRequestDeclinedResponseSchema.parse({
    data: toSchoolRequest(request),
  });
});
