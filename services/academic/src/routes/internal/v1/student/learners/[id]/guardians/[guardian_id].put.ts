import type { Learner } from "@athena/contracts";
import {
  learnerGuardianParamsSchema,
  learnerResponseSchema,
  updateLearnerGuardianWithTenantRequestSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { clearPrimary, findLink, updateGuardian, updateLink } from "../../../../../../../queries/student/guardians";
import { getDatabase } from "../../../../../../../utils/db";
import { studentErrors } from "../../../../../../../utils/errors";
import { loadLearner } from "../../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Update a learner's guardian",
    description:
      "Changes the relationship and contact flags for this learner and, when guardian is sent, the guardian's details (shared with siblings).",
    operationId: "updateLearnerGuardian",
    responses: {
      200: { description: "Updated; returns the learner" },
      404: { description: "GUARDIAN_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Learner }> => {
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);
  const input = await readValidatedBody(event, updateLearnerGuardianWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const learner = await withTenant(db, tenantId, async (tx) => {
    if (!(await findLink(tx, tenantId, id, guardianId))) throw studentErrors.guardianNotFound();

    if (input.is_primary) await clearPrimary(tx, tenantId, id, guardianId);
    await updateLink(tx, tenantId, id, guardianId, {
      relationship: input.relationship,
      isPrimary: input.is_primary,
      isEmergencyContact: input.is_emergency_contact,
      isFeePayer: input.is_fee_payer,
      canPickUp: input.can_pick_up,
      livesWith: input.lives_with,
    });
    if (input.guardian) await updateGuardian(tx, tenantId, guardianId, input.guardian);

    return loadLearner(tx, tenantId, id, true);
  });

  return learnerResponseSchema.parse({ data: learner });
});
