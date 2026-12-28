import { okResponseSchema, operatorForgotPasswordWithUrlRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findOperatorByEmail } from "../../../../../queries/platform/operators";
import { issuePasswordLink, systemMail } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { buildAuthLink, sendAuthMail } from "../../../../../utils/notify";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Email a link to choose a console password",
    description: "Also the first step for the first owner, who has no password yet. The answer is the same for every address.",
    operationId: "consoleForgotPassword",
    responses: {
      200: { description: "Accepted" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, operatorForgotPasswordWithUrlRequestSchema.parse);
  const found = await withConsole(getDatabase(event), async (tx) => {
    const operator = await findOperatorByEmail(tx, input.email);
    if (!operator) return null;
    const token = await issuePasswordLink(tx, operator.id, "reset");
    return token && { operator, token };
  });

  if (found) {
    sendAuthMail(event, systemMail(found.operator.email, found.operator.name, {
      heading: "Choose your console password",
      message: "Use the button below to choose a password for the Athena console.",
      action_label: "Choose a password",
      action_url: buildAuthLink(input.app_url, "/console/set-password", found.token),
      footnote: "This link works for 1 hour. If you did not ask for it, you can ignore this email.",
    }));
  }
  return okResponseSchema.parse({ ok: true });
});
