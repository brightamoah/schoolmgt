import type { DbClient } from "@athena/database";

/** Classes of years that are not closed: all of a school, or those in which the user teaches the class or a subject. */
export async function listOpenClasses(db: DbClient, tenantId: string, institutionId: string, teacherId?: string) {
  return db.query.classGroups.findMany({
    where: {
      tenantId,
      institutionId,
      status: "active",
      academicYear: {
        status: { ne: "closed" },
      },
      ...(teacherId
        ? {
            OR: [
              {
                teachers: { userId: teacherId },
              },
              {
                subjectTeachers: { userId: teacherId },
              },
            ],
          }
        : {}),
    },
    columns: { id: true, academicYearId: true, capacity: true },
  });
}

/** Current learners after `after`: of the school, or only of these classes. Health notes are read apart (`listHealthNotes`). */
export async function listLearnersForDevice(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  classIds: string[] | null,
  { after, limit }: { after: string | undefined; limit: number },
) {
  return db.query.learners.findMany({
    where: {
      tenantId,
      institutionId,
      status: {
        in: ["active", "suspended"],
      },
      ...(after
        ? {
            id: { gt: after },
          }
        : {}),
      ...(classIds
        ? {
            enrolments: {
              status: "active",
              classGroupId: { in: classIds },
            },
          }
        : {}),
    },
    columns: { medicalNotes: false, specialNeeds: false },
    limit,
    orderBy: { id: "asc" },
    with: {
      guardianLinks: {
        orderBy: { createdAt: "asc" },
        with: { guardian: true },
      },
      enrolments: {
        orderBy: { enrolledOn: "desc", createdAt: "desc" },
        with: {
          academicYear: {
            columns: { name: true, status: true },
          },
          classGroup: {
            columns: { name: true },
          },
          level: {
            columns: { name: true },
          },
          programme: {
            columns: { name: true },
          },
        },
      },
    },
  });
}

/** Only for a device an administrator approved. */
export async function listHealthNotes(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db.query.learners.findMany({
    where: {
      tenantId,
      id: { in: learnerIds },
    },
    columns: { id: true, medicalNotes: true, specialNeeds: true },
  });
}
