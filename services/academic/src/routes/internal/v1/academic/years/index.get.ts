import type { AcademicYearListResponse } from "@athena/contracts";
import { academicYearListResponseSchema, institutionScopeQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listYears } from "../../../../../queries/academic/years";
import { getDatabase } from "../../../../../utils/db";
import { toAcademicYear } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "List academic years",
    description: "Every academic year of an institution, newest first, with its periods and class count.",
    operationId: "listAcademicYears",
    responses: {
      200: { description: "Academic years" },
    },
  },
});

export default defineHandler(async (event): Promise<AcademicYearListResponse> => {
  const { tenant_id, institution_id } = await getValidatedQuery(event, institutionScopeQuerySchema.parse);
  const db = getDatabase(event);

  const years = await withTenant(db, tenant_id, tx => listYears(tx, tenant_id, institution_id));
  return academicYearListResponseSchema.parse({
    data: years.map(toAcademicYear),
  });
});
