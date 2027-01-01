import type { Birthday } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { birthdayListResponseSchema, hasPermission, sortBirthdays } from "@athena/contracts";

/** Birthdays in a school: learners for people who may see them, staff for their colleagues. Check the school first. */
export async function loadBirthdays(
  event: RequestEvent,
  session: Awaited<ReturnType<typeof requireAuthenticatedSession>>,
  query: { institution_id: string; from: string; to: string },
): Promise<Birthday[]> {
  const { permissions } = session.user;
  const [learners, staff] = await Promise.all([
    hasPermission(permissions, "learners.view")
      ? studentRequest(
          event,
          session.tenant.id,
          { method: "GET", path: "learners/birthdays", query },
          payload => birthdayListResponseSchema.parse(payload).data,
        )
      : [],
    hasPermission(permissions, "organisation.view")
      ? identityRequest(
          event,
          session,
          { method: "GET", path: "people/birthdays", query },
          payload => birthdayListResponseSchema.parse(payload).data,
        )
      : [],
  ]);
  return sortBirthdays([
    ...learners,
    ...staff,
  ]);
}
