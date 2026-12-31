import type { DraftResponse } from "@athena/contracts";
import { draftParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Drafts"],
    summary: "Delete a saved form draft",
  },
});

export default defineHandler(async (event): Promise<DraftResponse> => {
  const { name } = await getValidatedRouterParams(event, draftParamsSchema.parse, { decode: true });
  await removeDraft(event, name);
  setToast(event, null);
  return { data: null };
});
