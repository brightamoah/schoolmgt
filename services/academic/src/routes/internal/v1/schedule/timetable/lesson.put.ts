import { setLessonResponseSchema, setLessonWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { setLesson } from "../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Fill, change or empty one lesson",
    operationId: "setLesson",
    responses: {
      200: { description: "Success" },
      404: { description: "PERIOD_NOT_FOUND, CLASS_NOT_FOUND or COURSE_NOT_FOUND" },
      409: { description: "TEACHER_BUSY, ROOM_BUSY or PERIOD_CLOSED" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, setLessonWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    setLesson(tx, input.tenant_id, input));
  return setLessonResponseSchema.parse({ data });
});
