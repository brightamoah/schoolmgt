import type { SchoolLinkResponse } from "@athena/contracts";
import { schoolSearchQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Tenant & Public"],
    summary: "Find a school portal address",
  },
});

/** Public: finds a school's address by its short name, address or ID. Schools are never listed. */
export default defineHandler(async (event): Promise<SchoolLinkResponse> => {
  const { school } = await getValidatedQuery(event, schoolSearchQuerySchema.parse);
  return { data: await findSchoolLink(event, school) };
});
