import type { SchoolRequest } from "@athena/contracts";
import type { SchoolRequestRow } from "@athena/database";
import { HTTPError } from "nitro";

/** How long the confirmation link works; unconfirmed requests are deleted afterwards. */
export const REQUEST_LINK_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export function requestDecided() {
  return new HTTPError({
    status: 409,
    statusText: "SCHOOL_REQUEST_DECIDED",
    message: "Somebody already decided this request. Reload the page.",
  });
}

export function toSchoolRequest(row: SchoolRequestRow): SchoolRequest {
  if (row.status === "unconfirmed") throw new Error("An unconfirmed request must never be shown.");
  return {
    id: row.id,
    status: row.status,
    name: row.name,
    slug: row.slug,
    country_code: row.countryCode,
    timezone: row.timezone,
    default_locale: row.defaultLocale,
    admin_name: row.adminName,
    admin_email: row.adminEmail,
    phone: row.phone,
    note: row.note,
    decided_by_name: row.decidedByName,
    decided_at: row.decidedAt?.toISOString() ?? null,
    decline_reason: row.declineReason,
    created_at: row.createdAt.toISOString(),
  };
}
