import { idParamsSchema, isTenantOpen, platformSchoolDetailsResponseSchema, setSchoolStatusWithSessionRequestSchema } from "@athena/contracts";
import { setConsoleContext, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findSchool, lockSchool, setSchoolStatus } from "../../../../../../queries/tenant/schools";
import { recordAudit } from "../../../../../../utils/audit";
import { recordConsoleEvent, requireOperator } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { schoolNotFound, toSchoolDetails } from "../../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "Suspend a school or open it again",
    description: "A suspended school's address stops working for everyone. Its data stays.",
    operationId: "setSchoolStatus",
    responses: {
      200: { description: "Changed" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      404: { description: "SCHOOL_NOT_FOUND" },
      409: { description: "SCHOOL_STATUS_UNCHANGED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, setSchoolStatusWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const actor = await requireOperator(db, input.session_id);

  const data = await withTenant(db, id, async (tx) => {
    await lockSchool(tx, id);
    const school = await findSchool(tx, id);
    if (!school) throw schoolNotFound();
    const allowed = input.status === "suspended"
      ? isTenantOpen(school.status)
      : school.status === "suspended";
    if (!allowed) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_STATUS_UNCHANGED",
        message: "The school's status does not allow this. Reload the page.",
      });
    }
    await setSchoolStatus(tx, id, input.status);
    await recordAudit(event, tx, {
      tenantId: id,
      action: "platform_schools_status_put",
      actor,
      subjectId: id,
      subjectLabel: input.status === "suspended"
        ? "Suspended"
        : "Opened again",
    });
    await setConsoleContext(tx);
    await recordConsoleEvent(event, tx, input.status === "suspended"
      ? "school_suspended"
      : "school_reopened", actor, school.name);
    return toSchoolDetails(tx, { ...school, status: input.status });
  });
  return platformSchoolDetailsResponseSchema.parse({ data });
});
