import type { LogoRefResponse } from "@athena/contracts";
import { LOGO_MAX_BYTES, tenantSettingsParamsSchema } from "@athena/contracts";
import { detectImageType } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { replaceTenantLogo } from "../../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../../utils/db";
import { getFiles, logoObjectKey, newLogoRef } from "../../../../../utils/logo";
import { tenantNotFound } from "../../../../../utils/tenantSettings";

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Replace the institution logo",
    description: "The body is the image itself. Stored in the private bucket; the database keeps the reference.",
    operationId: "putTenantLogo",
    responses: {
      200: { description: "Logo stored" },
      404: { description: "TENANT_NOT_FOUND" },
      413: { description: "LOGO_TOO_LARGE" },
      415: { description: "LOGO_TYPE_INVALID" },
    },
  },
});

export default defineHandler(async (event): Promise<LogoRefResponse> => {
  const { id } = await getValidatedRouterParams(event, tenantSettingsParamsSchema.parse);
  const bytes = new Uint8Array(await event.req.arrayBuffer());

  if (bytes && bytes.byteLength > LOGO_MAX_BYTES) {
    throw new HTTPError({
      status: 413,
      statusText: "LOGO_TOO_LARGE",
      message: "The logo must be 256 KB or smaller.",
    });
  }
  const type = bytes
    ? detectImageType(bytes)
    : null;
  if (!bytes || !type) {
    throw new HTTPError({
      status: 415,
      statusText: "LOGO_TYPE_INVALID",
      message: "Upload a PNG, JPEG or WebP image.",
    });
  }

  const files = getFiles(event);
  const ref = newLogoRef(id, type);
  const key = logoObjectKey(ref, id)!;
  await files.put(key, new Uint8Array(bytes), {
    httpMetadata: { contentType: type },
  });

  // The file goes first so the database never points at a missing one; undo it if saving fails.
  const previous = await replaceTenantLogo(getDatabase(event), id, ref).catch(async (error) => {
    await files.delete(key);
    throw error;
  });
  if (!previous) {
    await files.delete(key);
    throw tenantNotFound();
  }

  const oldKey = logoObjectKey(previous.logoUrl, id);
  if (oldKey) await files.delete(oldKey).catch(error => console.error("[tenant] old logo not deleted", error));

  return {
    data: { logo_ref: ref },
  };
});
