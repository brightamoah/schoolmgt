import type { DraftResponse } from "@athena/contracts";
import { draftParamsSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event): Promise<DraftResponse> => {
  const { name } = await getValidatedRouterParams(event, draftParamsSchema.parse, { decode: true });
  await removeDraft(event, name);
  setToast(event, null);
  return { data: null };
});
