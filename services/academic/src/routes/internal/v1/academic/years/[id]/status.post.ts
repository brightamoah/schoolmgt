import type { AcademicYear } from "@athena/contracts";
import { academicStatusChangeWithTenantSchema, academicYearResponseSchema, idParamsSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { closeActivePeriodsOfYears } from "../../../../../../queries/academic/periods";
import { changeYearStatus, closeActiveYear, lockYear } from "../../../../../../queries/academic/years";
import { isAllowedStatusChange } from "../../../../../../utils/calendarRules";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, conflict, rethrowUnique } from "../../../../../../utils/errors";
import { loadYearDto } from "../../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Activate or close an academic year",
    description:
      "Planned → active (closes the institution's previous active year) or active → closed. Closing a year also closes its active period. Closed is final.",
    operationId: "changeAcademicYearStatus",
    responses: {
      200: { description: "Status changed" },
      404: { description: "YEAR_NOT_FOUND" },
      409: { description: "INVALID_STATUS_CHANGE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicYear }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId, status } = await readValidatedBody(
    event,
    academicStatusChangeWithTenantSchema.parse,
  );
  const db = getDatabase(event);

  try {
    const year = await withTenant(db, tenantId, async (tx) => {
      const current = await lockYear(tx, tenantId, id);
      if (!current) throw academicErrors.yearNotFound();
      if (!isAllowedStatusChange(current.status, status)) throw academicErrors.invalidStatusChange();

      // Closing a year (explicitly, or by activating its successor) also closes its active period.
      const closedYearIds = status === "active"
        ? (await closeActiveYear(tx, tenantId, current.institutionId)).map(year => year.id)
        : [id];
      await closeActivePeriodsOfYears(tx, tenantId, closedYearIds);

      const changed = await changeYearStatus(tx, tenantId, id, current.status, status);
      if (!changed) throw academicErrors.invalidStatusChange();

      return loadYearDto(tx, tenantId, id);
    });

    return academicYearResponseSchema.parse({ data: year });
  }
  catch (error) {
    // Two years activated at the same moment: the partial unique index lets only one win.
    rethrowUnique(error, () =>
      conflict("INVALID_STATUS_CHANGE", "Another year was activated at the same time. Refresh and try again."));
  }
});
