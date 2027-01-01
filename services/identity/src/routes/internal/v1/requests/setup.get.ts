import { requestSetupResponseSchema, requestSetupWithSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listRoles } from "../../../../queries/identity/roles";
import { listChart, listRequestTypes, listSchoolStaff } from "../../../../queries/workflow/requests";
import { getDatabase } from "../../../../utils/db";
import { requireRequestActor } from "../../../../utils/requestActor";
import { toRequestType } from "../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Kinds of requests, and who can decide them",
    operationId: "getRequestSetup",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await getValidatedQuery(event, requestSetupWithSessionQuerySchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const actor = await requireRequestActor(tx, input);
    const types = (await listRequestTypes(tx, input.tenant_id, input.institution_id)).map(toRequestType);
    if (!input.choices || !actor.managesRequests) {
      return {
        types: types.filter(type => type.active),
        choices: null,
      };
    }
    const chart = await listChart(tx, input.tenant_id, input.institution_id);
    const roles = await listRoles(tx, input.tenant_id);
    const staff = await listSchoolStaff(tx, input.tenant_id, input.institution_id);
    return {
      types,
      choices: {
        positions: chart.map(({ id, title }) => ({ id, title })),
        roles: roles.flatMap(({ id, name }) => (name
          ? [
              { id, name },
            ]
          : [])),
        people: staff.flatMap(({ userId, user }) => (user
          ? [
              { id: userId, name: user.name },
            ]
          : [])).toSorted((a, b) => a.name.localeCompare(b.name)),
      },
    };
  });
  return requestSetupResponseSchema.parse({ data });
});
