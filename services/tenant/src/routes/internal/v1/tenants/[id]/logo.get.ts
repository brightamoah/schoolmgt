import { tenantSettingsParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { findTenantLogo } from "../../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../../utils/db";
import { getFiles, logoNotFound, logoObjectKey } from "../../../../../utils/logo";

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Read the institution logo",
    description: "Returns the image. Callers decide who may see it.",
    operationId: "getTenantLogo",
    responses: {
      200: { description: "The image" },
      404: { description: "LOGO_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, tenantSettingsParamsSchema.parse);

  const key = logoObjectKey(await findTenantLogo(getDatabase(event), id), id);
  const file = key
    ? await getFiles(event).get(key)
    : null;
  if (!file) throw logoNotFound();

  event.res.headers.set("content-type", file.httpMetadata?.contentType ?? "application/octet-stream");
  return new Uint8Array(await file.arrayBuffer());
});
