import type { TranslationRequest, TranslationResult } from "@athena/contracts";
import type { H3Event } from "h3";
import { createError } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";

type AzureTranslation = {
  detectedLanguage?: {
    language?: string;
  };
  translations?: Array<{
    text?: string;
  }>;
};

const MAX_REQUEST_CHARS = 45_000;
const MAX_BATCH_TEXTS = 100;

function chunkTexts(texts: string[]): string[][] {
  const batches: string[][] = [];
  let batch: string[] = [];
  let characters = 0;

  for (const text of texts) {
    const wouldOverflow = characters + text.length > MAX_REQUEST_CHARS;
    if (batch.length > 0 && (wouldOverflow || batch.length >= MAX_BATCH_TEXTS)) {
      batches.push(batch);
      batch = [];
      characters = 0;
    }

    batch.push(text);
    characters += text.length;
  }

  if (batch.length > 0) {
    batches.push(batch);
  }

  return batches;
}

export async function translateWithAzure(
  event: H3Event,
  input: TranslationRequest,
): Promise<TranslationResult> {
  const config = useRuntimeConfig(event);
  const key = String(config["azureTranslatorKey"] ?? "");
  const region = String(config["azureTranslatorRegion"] ?? "");
  const endpoint = String(
    config["azureTranslatorEndpoint"] ?? "https://api.cognitive.microsofttranslator.com",
  ).replace(/\/$/, "");

  if (!key) {
    throw createError({
      statusCode: 500,
      statusMessage: "TRANSLATION_NOT_CONFIGURED",
      message: "Azure Translator is not configured.",
    });
  }

  const translations: string[] = [];
  let detectedLanguage: string | undefined;

  for (const batch of chunkTexts(input.texts)) {
    const query = new URLSearchParams({
      "api-version": "3.0",
      "from": input.source_locale,
      "to": input.target_locale,
    });

    const response = await fetch(`${endpoint}/translate?${query.toString()}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Ocp-Apim-Subscription-Key": key,
        "X-ClientTraceId": crypto.randomUUID(),
        ...(region
          ? { "Ocp-Apim-Subscription-Region": region }
          : {}),
      },
      body: JSON.stringify(batch.map(text => ({ Text: text }))),
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("[translation] Azure Translator failed", {
        status: response.status,
        detail,
      });

      throw createError({
        statusCode: 502,
        statusMessage: "TRANSLATION_PROVIDER_FAILED",
        message: "Azure Translator could not translate the request.",
      });
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || payload.length !== batch.length) {
      throw createError({
        statusCode: 502,
        statusMessage: "TRANSLATION_PROVIDER_INVALID_RESPONSE",
        message: "Azure Translator returned an unexpected response.",
      });
    }

    for (const item of payload as AzureTranslation[]) {
      const text = item.translations?.[0]?.text;
      if (typeof text !== "string") {
        throw createError({
          statusCode: 502,
          statusMessage: "TRANSLATION_PROVIDER_INVALID_RESPONSE",
          message: "Azure Translator returned an empty translation.",
        });
      }

      translations.push(text);
      detectedLanguage ??= item.detectedLanguage?.language;
    }
  }

  return {
    translations,
    ...(detectedLanguage
      ? { detected_language: detectedLanguage }
      : {}),
  };
}
