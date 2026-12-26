import type { DbClient } from "@athena/database";
import { findLevel } from "../queries/academic/levels";
import { findProgramme } from "../queries/academic/programmes";
import { findYearHeader } from "../queries/academic/years";
import { academicErrors, unprocessable } from "./errors";

type ClassReferences = {
  academicYearId: string;
  levelId: string | null;
  programmeId: string | null;
};

function invalidReference(what: string) {
  return unprocessable("INVALID_REFERENCE", `The selected ${what} does not belong to this institution.`);
}

/**
 * The academic year, level and programme of a class must belong to the same tenant and
 * institution (they are only linked by value across institutions), and the year must not be closed.
 */
export async function assertClassReferences(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  refs: ClassReferences,
): Promise<void> {
  const year = await findYearHeader(db, tenantId, refs.academicYearId);
  if (!year || year.institutionId !== institutionId) throw invalidReference("academic year");
  if (year.status === "closed") throw academicErrors.yearClosed();

  if (refs.levelId) {
    const level = await findLevel(db, tenantId, refs.levelId);
    if (!level || level.institutionId !== institutionId) throw invalidReference("level");
  }

  if (refs.programmeId) {
    const programme = await findProgramme(db, tenantId, refs.programmeId);
    if (!programme || programme.institutionId !== institutionId) throw invalidReference("programme");
  }
}
