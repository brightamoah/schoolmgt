import type { PlatformSchoolChangedResponse, TeamMemberChangedResponse } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";

/** Says plainly when the school was saved but its administrator got no email. */
export function answerSchoolChange(event: RequestEvent, { data, invitation_sent: sent }: PlatformSchoolChangedResponse) {
  const params = { name: data.name, email: data.invitation?.email };
  if (sent) setToast(event, "sent", { params });
  else setToast(event, "unsent", { params, kind: "warning" });
  return { data };
}

/** The same for somebody who was given access to the console. */
export function answerTeamInvitation(event: RequestEvent, { data, invitation_sent: sent }: TeamMemberChangedResponse) {
  const params = { name: data.name, email: data.email };
  if (sent) setToast(event, "sent", { params });
  else setToast(event, "unsent", { params, kind: "warning" });
  return { data };
}
