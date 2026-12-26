import {
  translationRequestSchema,
  translationResponseSchema,
} from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { translateWithDeepL } from "../../../../utils/deepl";

defineRouteMeta({
  openAPI: {
    tags: ["translation"],
    summary: "Translate text with DeepL",
    description:
      "Internal endpoint for translating application text. Used by locale sync jobs and other services.",
    operationId: "translateText",
    responses: {
      200: { description: "Translated text" },
      502: { description: "DeepL failed, its quota is used up, or it changed a placeholder" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, translationRequestSchema.parse);
  const result = await translateWithDeepL(input);

  return translationResponseSchema.parse({ data: result });
});
