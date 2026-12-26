import type { ApplicationStatus } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";

type AdmissionsRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/admissions/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | boolean | undefined>;
};

/**
 * Calls the admissions area of academic-service (`/internal/v1/admissions/**`; it moves to a dedicated
 * admissions-service later). `tenant_id` always comes from the session or, on public pages, the resolved host.
 */
export function admissionsRequest<T>(
  event: RequestEvent,
  tenantId: string,
  request: AdmissionsRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams();
  const sendsBody = request.method === "POST" || request.method === "PUT";

  if (!sendsBody) params.set("tenant_id", tenantId);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }

  const search = params.size > 0
    ? `?${params}`
    : "";

  return callService(
    event,
    "ACADEMIC",
    `/internal/v1/admissions/${request.path}${search}`,
    {
      method: request.method,
      ...(sendsBody
        ? {
            body: { ...request.body, tenant_id: tenantId },
          }
        : {}),
    },
    parse,
  );
}

/** Today's date at each of the tenant's schools, for requests made through a private link. */
export async function schoolDates(event: RequestEvent, tenantId: string): Promise<Record<string, string>> {
  const institutions = await listTenantInstitutions(event, tenantId);
  return Object.fromEntries(institutions.map(item => [
    item.id,
    schoolToday(item),
  ]));
}

/** Emails are sent in English, like every other Athena email. */
const statusTexts: Record<ApplicationStatus, string> = {
  submitted: "the application was received.",
  under_review: "the application is being reviewed.",
  waitlisted: "the application is on the waiting list.",
  offered: "you have been offered a place. Open the link to accept or decline it.",
  accepted: "the place is confirmed.",
  declined: "the offer was declined.",
  rejected: "we are sorry, we cannot offer a place this time.",
  withdrawn: "the application was withdrawn.",
  enrolled: "enrolment is complete.",
};

type ApplicationMail = {
  to: string | null;
  recipient: string;
  learner: string;
  reference: string;
  token: string;
  /** Set for an update; without it the "received" email is sent. */
  status?: ApplicationStatus;
  message?: string | null;
};

/** Emails the family. A failed email never fails the request: the change is already saved. */
export async function mailApplicant(event: RequestEvent, mail: ApplicationMail): Promise<void> {
  if (!mail.to) return;
  const tenant = await resolveTenant(event);
  try {
    await callService(
      event,
      "NOTIFICATION",
      "/internal/v1/mail/send",
      {
        method: "POST",
        body: {
          tenant_id: tenant.id,
          to: mail.to,
          template: mail.status
            ? "application_update"
            : "application_received",
          data: {
            tenant_name: tenant.name,
            name: mail.recipient,
            learner_name: mail.learner,
            reference: mail.reference,
            // The token stays in the fragment, so it never reaches a server log.
            action_url: `${getTenantAppUrl(event, tenant)}/admissions/track#${mail.token}`,
            ...(mail.status
              ? { status_text: statusTexts[mail.status] }
              : {}),
            ...(mail.message
              ? { message: mail.message }
              : {}),
          },
        },
      },
      () => null,
    );
  }
  catch (error) {
    console.error("[portal] application email failed", error);
  }
}
