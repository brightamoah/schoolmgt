import type { AcademicYear } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { findYear, lockYear } from "../queries/academic/years";
import { academicErrors } from "./errors";
import { toAcademicYear } from "./mappers";

/** Loads a year with its periods and class count as the API DTO, or throws 404 `YEAR_NOT_FOUND`. */
export async function loadYearDto(db: DbClient, tenantId: string, id: string): Promise<AcademicYear> {
  const year = await findYear(db, tenantId, id);
  if (!year) throw academicErrors.yearNotFound();
  return toAcademicYear(year);
}

/** Locks the year row for the rest of the transaction; throws 404 when missing, 409 when closed. */
export async function lockOpenYear(db: DbClient, tenantId: string, id: string) {
  const year = await lockYear(db, tenantId, id);
  if (!year) throw academicErrors.yearNotFound();
  if (year.status === "closed") throw academicErrors.yearClosed();
  return year;
}
