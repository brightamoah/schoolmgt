import type { SchoolRequestListResponse } from "@athena/contracts";
import { schoolRequestListWithSessionQuerySchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countSchoolRequests, listSchoolRequests } from "../../../../../queries/platform/schoolRequests";
import { requireOperator } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { requireSchoolHostSuffix } from "../../../../../utils/platform";
import { toSchoolRequest } from "../../../../../utils/schoolRequests";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Schools that asked to join",
    operationId: "listSchoolRequests",
    responses: {
      200: { description: "Success" },
      401: { description: "CONSOLE_SESSION_INVALID" },
    },
  },
});

export default defineHandler(async (event): Promise<SchoolRequestListResponse> => {
  const query = await getValidatedQuery(event, schoolRequestListWithSessionQuerySchema.parse);
  const db = getDatabase(event);
  await requireOperator(db, query.session_id);

  return withConsole(db, async (tx) => {
    const rows = await listSchoolRequests(tx, {
      status: query.status,
      limit: query.page_size,
      offset: (query.page - 1) * query.page_size,
    });
    return {
      data: rows.map(toSchoolRequest),
      meta: {
        total: await countSchoolRequests(tx, query.status),
        page: query.page,
        page_size: query.page_size,
      },
      host_suffix: requireSchoolHostSuffix(),
    };
  });
});
