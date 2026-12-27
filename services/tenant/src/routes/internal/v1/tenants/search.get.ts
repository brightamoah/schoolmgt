import { readSchoolLookup, schoolSearchQuerySchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findTenantAddress } from "../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Find a school's address",
    description: "Finds an open tenant by its short name, one of its addresses or its ID. Only an exact match is answered.",
    operationId: "searchTenant",
    responses: {
      200: { description: "The school's name and main address" },
      404: { description: "No open school matches" },
    },
  },
});

export default defineHandler(async (event) => {
  const { school } = await getValidatedQuery(event, schoolSearchQuerySchema.parse);
  const address = await findTenantAddress(getDatabase(event), readSchoolLookup(school));

  if (!address) {
    throw new HTTPError({
      status: 404,
      statusText: "SCHOOL_NO_MATCH",
      message: "No school matches this name, address or ID.",
    });
  }

  return { data: address };
});
