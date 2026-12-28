import { okResponseSchema, schoolRequestWithUrlSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { createOpaqueToken, hashOpaqueToken } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import {
  countRecentSchoolRequests,
  createSchoolRequest,
  deleteUnconfirmedSchoolRequests,
} from "../../../../../queries/platform/schoolRequests";
import { isSchoolSlugTaken } from "../../../../../queries/tenant/schools";
import { systemMail } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { buildAuthLink, sendTenantMail } from "../../../../../utils/notify";
import { REQUEST_LINK_TTL_MS } from "../../../../../utils/schoolRequests";

const MAX_PER_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Ask for a school (public form)",
    description: "Stays invisible to the console until the person confirms the email address.",
    operationId: "createSchoolRequest",
    responses: {
      200: { description: "Saved, and a confirmation link was emailed" },
      409: { description: "SCHOOL_SLUG_TAKEN" },
      429: { description: "SCHOOL_REQUEST_LIMIT" },
      502: { description: "MAIL_DELIVERY_FAILED" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, schoolRequestWithUrlSchema.parse);
  const db = getDatabase(event);
  if (await isSchoolSlugTaken(db, input.slug)) {
    throw new HTTPError({
      status: 409,
      statusText: "SCHOOL_SLUG_TAKEN",
      message: "Another school already uses this short name.",
      data: {
        params: { slug: input.slug },
      },
    });
  }

  const token = createOpaqueToken();
  const tokenHash = await hashOpaqueToken(token);
  await withConsole(db, async (tx) => {
    await deleteUnconfirmedSchoolRequests(tx, new Date(Date.now() - REQUEST_LINK_TTL_MS));
    if (await countRecentSchoolRequests(tx, input.admin_email, new Date(Date.now() - DAY_MS)) >= MAX_PER_DAY) {
      throw new HTTPError({
        status: 429,
        statusText: "SCHOOL_REQUEST_LIMIT",
        message: "This email address already sent several requests today. Try again tomorrow.",
      });
    }
    await createSchoolRequest(tx, {
      name: input.name,
      slug: input.slug,
      countryCode: input.country_code,
      timezone: input.timezone,
      defaultLocale: input.default_locale,
      adminName: input.admin_name,
      adminEmail: input.admin_email,
      phone: input.phone || null,
      note: input.note || null,
      tokenHash,
    });
  });

  try {
    await sendTenantMail(event, systemMail(input.admin_email, input.admin_name, {
      heading: "Confirm your request",
      message: `You asked for ${input.name} to join Athena. Confirm your email address so we can look at the request.`,
      action_label: "Confirm request",
      action_url: buildAuthLink(input.app_url, "/request-school/confirm", token),
      footnote: "This link works for 3 days. If you did not ask for this, you can ignore this email.",
    }));
  }
  catch (error) {
    console.error("[identity] school request email was not delivered", error instanceof Error
      ? error.message
      : String(error));
    // Without the email the request can never be confirmed, so the person must know.
    throw new HTTPError({
      status: 409,
      statusText: "SCHOOL_REQUEST_NOT_SENT",
      message: "We could not send the confirmation email. Check the address and try again.",
    });
  }
  return okResponseSchema.parse({ ok: true });
});
