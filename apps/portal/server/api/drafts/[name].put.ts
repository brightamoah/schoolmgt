import type { DraftResponse } from "@athena/contracts";
import { draftParamsSchema, saveDraftRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Drafts"],
    summary: "Save a form draft",
  },
});

/** Keeps what someone is typing. Runs by itself, so it answers without a toast. */
export default defineHandler(async (event): Promise<DraftResponse> => {
  const { name } = await getValidatedRouterParams(event, draftParamsSchema.parse, { decode: true });
  const draft = await readValidatedBody(event, saveDraftRequestSchema.parse);
  const session = await requireAuthenticatedSession(event);
  await enforceRateLimit(event, "draft", session.user.id, "drafts");
  await writeDraft(event, name, draft);
  setToast(event, null);
  return { data: null };
});
