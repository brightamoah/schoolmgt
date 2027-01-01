import { allowedModulesWithSessionRequestSchema, idParamsSchema, moduleKeySchema, platformSchoolDetailsResponseSchema } from "@athena/contracts";
import { setConsoleContext, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findSchool, lockSchool, setBlockedModules } from "../../../../../../queries/tenant/schools";
import { recordAudit } from "../../../../../../utils/audit";
import { recordConsoleEvent, requireOperator } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { schoolNotFound, toSchoolDetails } from "../../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Choose what a customer's schools may use",
    description: "Not allowed means closed in every school of the customer. Records stay.",
    operationId: "setAllowedModules",
    responses: {
      200: { description: "Changed" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      404: { description: "SCHOOL_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, allowedModulesWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const actor = await requireOperator(db, input.session_id);
  const blockedModules = moduleKeySchema.options.filter(key => !input.allowed.includes(key));

  const data = await withTenant(db, id, async (tx) => {
    await lockSchool(tx, id);
    const school = await findSchool(tx, id);
    if (!school) throw schoolNotFound();
    await setBlockedModules(tx, id, blockedModules);
    await recordAudit(event, tx, {
      tenantId: id,
      action: "platform_schools_modules_put",
      actor,
      subjectId: id,
      subjectLabel: input.allowed.join(", "),
    });
    await setConsoleContext(tx);
    await recordConsoleEvent(event, tx, "school_modules", actor, school.name);
    return toSchoolDetails(tx, { ...school, blockedModules });
  });
  return platformSchoolDetailsResponseSchema.parse({ data });
});
