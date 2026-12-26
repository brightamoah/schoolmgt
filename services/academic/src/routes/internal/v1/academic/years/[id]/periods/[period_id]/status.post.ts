import type { AcademicYear } from "@athena/contracts";
import {
  academicPeriodParamsSchema,
  academicStatusChangeWithTenantSchema,
  academicYearResponseSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import {
  changePeriodStatus,
  closeOtherActivePeriods,
  findPeriod,
} from "../../../../../../../../queries/academic/periods";
import { lockYear } from "../../../../../../../../queries/academic/years";
import { isAllowedStatusChange } from "../../../../../../../../utils/calendarRules";
import { getDatabase } from "../../../../../../../../utils/db";
import { academicErrors, conflict } from "../../../../../../../../utils/errors";
import { loadYearDto } from "../../../../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Activate or close an academic period",
    description:
      "Planned → active (the year must be active; its other active period is closed) or active → closed. Returns the whole year.",
    operationId: "changeAcademicPeriodStatus",
    responses: {
      200: { description: "Status changed" },
      404: { description: "YEAR_NOT_FOUND or PERIOD_NOT_FOUND" },
      409: { description: "YEAR_NOT_ACTIVE or INVALID_STATUS_CHANGE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicYear }> => {
  const { id, period_id: periodId } = await getValidatedRouterParams(event, academicPeriodParamsSchema.parse);
  const { tenant_id: tenantId, status } = await readValidatedBody(
    event,
    academicStatusChangeWithTenantSchema.parse,
  );
  const db = getDatabase(event);

  const year = await withTenant(db, tenantId, async (tx) => {
    const locked = await lockYear(tx, tenantId, id);
    if (!locked) throw academicErrors.yearNotFound();

    const period = await findPeriod(tx, tenantId, id, periodId);
    if (!period) throw academicErrors.periodNotFound();
    if (!isAllowedStatusChange(period.status, status)) throw academicErrors.invalidStatusChange();

    if (status === "active") {
      if (locked.status !== "active") {
        throw conflict("YEAR_NOT_ACTIVE", "Activate the academic year before activating one of its periods.");
      }
      await closeOtherActivePeriods(tx, tenantId, id, periodId);
    }

    const changed = await changePeriodStatus(tx, tenantId, id, periodId, period.status, status);
    if (!changed) throw academicErrors.invalidStatusChange();

    return loadYearDto(tx, tenantId, id);
  });

  return academicYearResponseSchema.parse({ data: year });
});
