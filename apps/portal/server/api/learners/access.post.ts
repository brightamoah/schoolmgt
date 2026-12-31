import type { GrantFamilyAccessResponse } from "@athena/contracts";
import { familySubjectStateResponseSchema, grantFamilyAccessRequestSchema, inviteFamilyResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { createError, defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Grant family portal access",
  },
});

/** Gives a guardian or learner portal access: links an existing account or emails an invitation. */
export default defineHandler(async (event): Promise<GrantFamilyAccessResponse> => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, grantFamilyAccessRequestSchema.parse);
  await enforceRateLimit(event, "invite-family", session.user.id, "bulk");

  const { data: subject } = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "family/access",
      query: { subject_type: input.subject_type, subject_id: input.subject_id },
    },
    payload => familySubjectStateResponseSchema.parse(payload),
  );
  if (subject.user_id) {
    throw createError({
      status: 409,
      statusText: "ACCESS_ALREADY_LINKED",
      message: "This person already has portal access.",
    });
  }

  const { data } = await callService(
    event,
    "IDENTITY",
    "/internal/v1/people/family-access",
    {
      method: "POST",
      body: {
        ...input,
        name: subject.name,
        institution_ids: subject.institution_ids,
        tenant_id: session.tenant.id,
        session_id: session.sessionId,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => inviteFamilyResponseSchema.parse(payload),
  );
  if (!data.user_id) {
    setToast(event, "invited", {
      params: { name: subject.name },
    });
    return {
      data: { outcome: "invited" },
    };
  }

  await setFamilyAccount(event, session.tenant.id, { type: input.subject_type, id: input.subject_id }, data.user_id);
  setToast(event, "linked", {
    params: { name: subject.name },
  });
  return {
    data: { outcome: "linked" },
  };
});
