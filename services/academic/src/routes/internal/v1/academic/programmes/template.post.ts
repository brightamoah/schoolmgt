import type { Programme } from "@athena/contracts";
import { programmeListResponseSchema, programmeTemplateWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertProgrammesSkippingExisting, listProgrammes } from "../../../../../queries/academic/programmes";
import { getDatabase } from "../../../../../utils/db";
import { toProgramme } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create suggested programmes",
    description:
      "Inserts programmes the admin confirmed (for example the Ghana SHS electives). Codes the institution already uses are skipped, so the call is safe to repeat.",
    operationId: "applyProgrammeTemplate",
    responses: {
      201: { description: "All programmes of the institution" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Programme[] }> => {
  const input = await readValidatedBody(event, programmeTemplateWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;
  const institutionId = input.institution_id;

  const rows = await withTenant(db, tenantId, async (tx) => {
    await insertProgrammesSkippingExisting(
      tx,
      input.programmes.map(programme => ({
        tenantId,
        institutionId,
        code: programme.code,
        name: programme.name,
        award: programme.award,
        description: null,
        durationPeriods: null,
        creditsRequired: null,
        status: "active",
      })),
    );
    return listProgrammes(tx, tenantId, institutionId);
  });

  event.res.status = 201;
  return programmeListResponseSchema.parse({
    data: rows.map(toProgramme),
  });
});
