import { birthdayIn, birthdayKeys, birthdayListResponseSchema, learnerBirthdayQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listLearnerBirthdays } from "../../../../../queries/student/learners";
import { getDatabase } from "../../../../../utils/db";
import { photoVersion } from "../../../../../utils/photos";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Birthdays of current learners between two dates",
    operationId: "listLearnerBirthdays",
    responses: {
      200: { description: "Birthdays" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, learnerBirthdayQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, tx =>
    listLearnerBirthdays(tx, query.tenant_id, query.institution_id, birthdayKeys(query.from, query.to)));

  return birthdayListResponseSchema.parse({
    data: rows.flatMap((row) => {
      const date = row.dateOfBirth && birthdayIn(row.dateOfBirth, query.from, query.to);
      if (!row.dateOfBirth || !date) return [];
      return [
        {
          kind: "learner",
          id: row.id,
          name: [row.firstName, row.middleName, row.lastName].filter(Boolean).join(" "),
          date,
          turns: Number(date.slice(0, 4)) - Number(row.dateOfBirth.slice(0, 4)),
          class_name: row.enrolments[0]?.classGroup?.name ?? null,
          photo_version: photoVersion(row.photoRef),
        },
      ];
    }),
  });
});
