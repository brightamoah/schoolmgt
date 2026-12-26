import type { EducationLevel } from "@athena/contracts";
import { educationLevelListResponseSchema, reorderLevelsWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listLevels, setLevelSequence } from "../../../../../queries/academic/levels";
import { isExactIdSet } from "../../../../../utils/calendarRules";
import { getDatabase } from "../../../../../utils/db";
import { unprocessable } from "../../../../../utils/errors";
import { toEducationLevel } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Reorder education levels",
    description: "Sets the order of every level of an institution. Returns all levels in the new order.",
    operationId: "reorderEducationLevels",
    responses: {
      200: { description: "Levels reordered" },
      422: { description: "INVALID_LEVEL_ORDER" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: EducationLevel[] }> => {
  const input = await readValidatedBody(event, reorderLevelsWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const levels = await withTenant(db, tenantId, async (tx) => {
    const current = await listLevels(tx, tenantId, input.institution_id);
    if (!isExactIdSet(input.ids, current.map(level => level.id))) {
      throw unprocessable(
        "INVALID_LEVEL_ORDER",
        "The new order must list every level of this institution exactly once. Refresh and try again.",
      );
    }

    for (const [index, id] of input.ids.entries()) {
      await setLevelSequence(tx, tenantId, id, index + 1);
    }

    return listLevels(tx, tenantId, input.institution_id);
  });

  return educationLevelListResponseSchema.parse({
    data: levels.map(toEducationLevel),
  });
});
