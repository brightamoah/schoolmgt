import type { Institution } from "@athena/contracts";

/** The school's address, then its phone, email and website: the lines under its name on documents. */
export function schoolContactLines(institution: Institution): string[] {
  return [
    [
      institution.address_line1,
      institution.address_line2,
      institution.city,
      institution.region,
    ].filter(Boolean).join(", "),
    [institution.phone, institution.email, institution.website].filter(Boolean).join(" · "),
  ].filter(Boolean);
}
