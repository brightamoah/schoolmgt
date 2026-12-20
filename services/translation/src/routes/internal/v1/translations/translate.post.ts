import {
  translationRequestSchema,
  translationResponseSchema,
} from "@athena/contracts";
import { defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { translateWithAzure } from "../../../../utils/azure";

defineRouteMeta({
  openAPI: {
    tags: ["translation"],
    summary: "Translate text with Azure Translator",
    description:
      "Internal endpoint for translating application text. Used by locale sync jobs and other services.",
    operationId: "translateText",
    responses: {
      200: { description: "Translated text" },
      502: { description: "Azure Translator failed" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, translationRequestSchema.parse);
  const result = await translateWithAzure(event, input);

  return translationResponseSchema.parse({ data: result });
});
