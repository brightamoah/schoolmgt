import type { SetupRecords } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import {
  academicYearListResponseSchema,
  classGroupListResponseSchema,
  courseListResponseSchema,
  educationLevelListResponseSchema,
  hasPermission,
  houseListResponseSchema,
  invitationListResponseSchema,
  memberListResponseSchema,
  programmeListResponseSchema,
  setupRecordsQuerySchema,
  setupRecordsResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Get current school setup snapshot",
  },
});

/** One page of members is at most this long. */
const MEMBER_PAGE = 100;
const MEMBER_PAGES = 20;

/** People who are on the staff, or whose invitation is still open. */
async function listStaff(event: RequestEvent, tenantId: string, sessionId: string): Promise<SetupRecords["staff"]> {
  const scope = { tenant_id: tenantId, session_id: sessionId };
  const members = (page: number) => callService(
    event,
    "IDENTITY",
    `/internal/v1/people/members?${new URLSearchParams({
      ...scope,
      page: String(page),
      page_size: String(MEMBER_PAGE),
      group: "all",
    })}`,
    { method: "GET" },
    payload => memberListResponseSchema.parse(payload),
  );
  const [first, invitations] = await Promise.all([
    members(1),
    callService(
      event,
      "IDENTITY",
      `/internal/v1/people/invitations?${new URLSearchParams({ ...scope, include_closed: "false" })}`,
      { method: "GET" },
      payload => invitationListResponseSchema.parse(payload),
    ),
  ]);
  const people = [...first.data];
  const pages = Math.min(MEMBER_PAGES, Math.ceil(first.meta.total / MEMBER_PAGE));
  for (let page = 2; page <= pages; page++) people.push(...(await members(page)).data);

  return [
    ...people,
    ...invitations.data,
  ].map(({ email, name, role, institution_ids }) => ({ email, name, role, institution_ids }));
}

/** What the school has now, to fill in the setup template and to compare a file with. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const { institution_id: institutionId } = await getValidatedQuery(event, setupRecordsQuerySchema.parse);
  const tenantId = session.tenant.id;
  const can = (permission: Parameters<typeof hasPermission>[1]) => hasPermission(session.user.permissions, permission);

  const institution = institutionId
    ? await requireInstitution(event, tenantId, institutionId)
    : null;
  const list = <T>(path: string, parse: (payload: unknown) => { data: T[] }): Promise<{ data: T[] }> => institution
    ? academicRequest(event, tenantId, {
        method: "GET",
        path,
        query: { institution_id: institution.id },
      }, parse)
    : Promise.resolve({ data: [] });

  const [years, levels, programmes, courses, classes, houses, staff] = await Promise.all([
    list("years", payload => academicYearListResponseSchema.parse(payload)),
    list("levels", payload => educationLevelListResponseSchema.parse(payload)),
    list("programmes", payload => programmeListResponseSchema.parse(payload)),
    list("courses", payload => courseListResponseSchema.parse(payload)),
    list("classes", payload => classGroupListResponseSchema.parse(payload)),
    institution && can("learners.view")
      ? studentRequest(
          event,
          tenantId,
          {
            method: "GET",
            path: "houses",
            query: { institution_id: institution.id },
          },
          payload => houseListResponseSchema.parse(payload),
        )
      : { data: [] },
    can("people.manage")
      ? listStaff(event, tenantId, session.sessionId)
      : [],
  ]);

  return setupRecordsResponseSchema.parse({
    data: {
      institution,
      years: years.data,
      levels: levels.data,
      programmes: programmes.data,
      courses: courses.data,
      classes: classes.data,
      houses: houses.data,
      staff,
    },
  });
});
