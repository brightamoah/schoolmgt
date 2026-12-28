import type { SchoolRequestConfirmedResponse } from "@athena/contracts";
import { confirmSchoolRequestWithUrlSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { hashOpaqueToken } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listOperators } from "../../../../../queries/platform/operators";
import { confirmSchoolRequest } from "../../../../../queries/platform/schoolRequests";
import { systemMail } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { buildAuthLink, sendAuthMail } from "../../../../../utils/notify";
import { REQUEST_LINK_TTL_MS } from "../../../../../utils/schoolRequests";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Confirm the email address of a school request",
    description: "Shows the request in the console and tells the owners by email.",
    operationId: "confirmSchoolRequest",
    responses: {
      200: { description: "Confirmed" },
      400: { description: "TOKEN_INVALID" },
    },
  },
});

export default defineHandler(async (event): Promise<SchoolRequestConfirmedResponse> => {
  const input = await readValidatedBody(event, confirmSchoolRequestWithUrlSchema.parse);
  const tokenHash = await hashOpaqueToken(input.token);

  const { request, owners } = await withConsole(getDatabase(event), async (tx) => {
    const confirmed = await confirmSchoolRequest(tx, tokenHash, new Date(Date.now() - REQUEST_LINK_TTL_MS));
    if (!confirmed) {
      throw new HTTPError({
        status: 400,
        statusText: "TOKEN_INVALID",
        message: "This link has expired or was already used.",
      });
    }
    return {
      request: confirmed,
      owners: (await listOperators(tx)).filter(row => row.role === "owner"),
    };
  });

  if (input.console_url) {
    for (const owner of owners) {
      sendAuthMail(event, systemMail(owner.email, owner.name, {
        heading: "A school asks to join",
        message: `${request.name} asked to join Athena. Contact: ${request.adminName}, ${request.adminEmail}.`,
        action_label: "Open the request",
        action_url: buildAuthLink(input.console_url, "/console/requests"),
        footnote: "You receive this because you are an owner of the Athena console.",
      }));
    }
  }
  return {
    data: { name: request.name },
  };
});
