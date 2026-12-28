import { mailMessageListQuerySchema, mailMessageListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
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
