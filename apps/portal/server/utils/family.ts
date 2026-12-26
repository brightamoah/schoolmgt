import type { FamilySubjectType, Institution } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { familyLearnerListResponseSchema } from "@athena/contracts";
import { createError } from "nuxt/server";

/** Links a guardian or learner record to an account, or unlinks it with `null`. */
export function setFamilyAccount(
  event: RequestEvent,
  tenantId: string,
  subject: { type: FamilySubjectType; id: string },
  userId: string | null,
): Promise<unknown> {
  return studentRequest(
    event,
    tenantId,
    {
      method: "PUT",
      path: "family/access",
      body: { subject_type: subject.type, subject_id: subject.id, user_id: userId },
    },
    payload => payload,
  );
}

/** The school of a learner linked to the account; 404 when the learner is not linked. */
export async function requireFamilyInstitution(
  event: RequestEvent,
  tenantId: string,
  userId: string,
  learnerId: string,
): Promise<Institution> {
  const { data: learners } = await studentRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "family/learners",
      query: { user_id: userId },
    },
    payload => familyLearnerListResponseSchema.parse(payload),
  );
  const learner = learners.find(item => item.id === learnerId);
  if (!learner) {
    throw createError({
      status: 404,
      statusText: "LEARNER_NOT_FOUND",
      message: "The learner was not found.",
    });
  }
  return requireInstitution(event, tenantId, learner.institution_id);
}
