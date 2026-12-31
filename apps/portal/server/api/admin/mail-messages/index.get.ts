import { mailMessageListQuerySchema, mailMessageListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "List outgoing email log",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);
  const { status, page, page_size } = await getValidatedQuery(event, mailMessageListQuerySchema.parse);
  const query = new URLSearchParams({
    tenant_id: session.tenant.id,
    page: String(page),
    page_size: String(page_size),
    ...(status
      ? { status }
      : {}),
  });

  return callService(
    event,
    "NOTIFICATION",
    `/internal/v1/mail/messages?${query}`,
    { method: "GET" },
    payload => mailMessageListResponseSchema.parse(payload),
  );
});
