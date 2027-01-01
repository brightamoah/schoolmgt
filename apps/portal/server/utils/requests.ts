import type { SavedRequest, StaffRequest } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import type { Notice } from "./notices";

/** Emails whoever is next, or the person who asked once it is settled, and keeps their addresses on the server. */
export async function answerRequest(
  event: RequestEvent,
  tenantId: string,
  { data, notices }: SavedRequest,
): Promise<{ data: StaffRequest }> {
  const institutions = await listTenantInstitutions(event, tenantId);
  const school = institutions.find(item => item.id === data.institution_id)?.name ?? "";
  const comment = data.steps.findLast(step => step.comment)?.comment;
  const words = {
    decide: {
      subject: `${data.requester_name} asks: ${data.title}`,
      heading: "A request waits for you",
      message: `${data.requester_name} sent a request (${data.type_name}): ${data.title}. Open it to approve or decline.`,
      actionLabel: "Open the request",
    },
    approved: {
      subject: `Approved: ${data.title}`,
      heading: "Your request is approved",
      message: `Your request "${data.title}" (${data.type_name}) is approved.`,
      actionLabel: "See the request",
    },
    declined: {
      subject: `Declined: ${data.title}`,
      heading: "Your request is declined",
      message: `Your request "${data.title}" (${data.type_name}) is declined.${comment
        ? ` Reason: ${comment}`
        : ""}`,
      actionLabel: "See the request",
    },
  };
  sendNoticesLater(event, school, notices.map(({ kind, name, email }): Notice => ({
    ...words[kind],
    to: email,
    name,
    path: `/requests?open=${data.id}`,
  })));
  return { data };
}
