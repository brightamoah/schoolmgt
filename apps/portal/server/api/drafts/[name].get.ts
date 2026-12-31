import type { DraftResponse } from "@athena/contracts";
import { draftParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Drafts"],
    summary: "Get a saved form draft",
  },
});

/** The signed-in person's own draft of a form, or null. */
export default defineHandler(async (event): Promise<DraftResponse> => {
  const { name } = await getValidatedRouterParams(event, draftParamsSchema.parse, { decode: true });
  return {
    data: await readDraft(event, name),
  };
});
