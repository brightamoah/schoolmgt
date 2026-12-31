import {
  guardianDetails,
  learnerGuardianParamsSchema,
  savedLearnerResponseSchema,
  updateLearnerGuardianWithTenantRequestSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { clearPrimary, findLinkDetails, lockGuardian, updateGuardian, updateLink } from "../../../../../../../queries/student/guardians";
import { isRepeated } from "../../../../../../../utils/changes";
import { getDatabase } from "../../../../../../../utils/db";
import { studentErrors } from "../../../../../../../utils/errors";
import { loadLearner, sameGuardian } from "../../../../../../../utils/learners";
import { toLearnerGuardian } from "../../../../../../../utils/studentMappers";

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
      409: { description: "GUARDIAN_CHANGED or CHANGE_ID_USED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);
  const input = await readValidatedBody(event, updateLearnerGuardianWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const result = await withTenant(db, tenantId, async (tx) => {
    if (await isRepeated(tx, tenantId, "guardian", input, guardianId)) {
      return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
    }
    // Before reading: siblings share the guardian, so somebody may be saving them from another learner's page.
    await lockGuardian(tx, tenantId, guardianId);
    const live = await findLinkDetails(tx, tenantId, id, guardianId);
    if (!live) throw studentErrors.guardianNotFound();
    if (input.base && !sameGuardian(input.base, guardianDetails(toLearnerGuardian(live)))) throw studentErrors.guardianChanged();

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

    return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
  });

  return savedLearnerResponseSchema.parse(result);
});
