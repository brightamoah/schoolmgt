import type { Learner } from "@athena/contracts";
import { changeLearnerStatusWithTenantRequestSchema, idParamsSchema, learnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { closeActiveEnrolments } from "../../../../../../queries/student/enrolments";
import { findLearner, setLearnerStatus } from "../../../../../../queries/student/learners";
import { getDatabase } from "../../../../../../utils/db";
import { planStatusChange, today } from "../../../../../../utils/enrolmentRules";
import { studentErrors } from "../../../../../../utils/errors";
import { loadLearner } from "../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Change a learner's status",
    description:
      "Suspends, re-admits or records that a learner left (graduated, transferred, withdrawn, deceased). Leaving closes the active enrolment on the effective date.",
    operationId: "changeLearnerStatus",
    responses: {
      200: { description: "Learner updated" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "STATUS_UNCHANGED" },
      422: { description: "INVALID_DATE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Learner }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, changeLearnerStatusWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const learner = await withTenant(db, tenantId, async (tx) => {
    const current = await findLearner(tx, tenantId, id);
    if (!current) throw studentErrors.learnerNotFound();

    const effectiveOn = input.effective_on ?? today();
    const plan = planStatusChange(current, input.status, effectiveOn);
    if (plan === "STATUS_UNCHANGED") throw studentErrors.statusUnchanged();
    if (plan === "INVALID_DATE") throw studentErrors.invalidDate();

    await setLearnerStatus(tx, tenantId, id, {
      status: input.status,
      statusReason: input.reason,
      leftOn: plan.leftOn,
    });
    if (plan.closeEnrolmentsAs) {
      await closeActiveEnrolments(tx, tenantId, id, {
        status: plan.closeEnrolmentsAs,
        leftOn: effectiveOn,
        reason: input.reason,
      });
    }
    return loadLearner(tx, tenantId, id, true);
  });

  return learnerResponseSchema.parse({ data: learner });
});
