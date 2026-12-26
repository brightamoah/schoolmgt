import type { TranslationRequest, TranslationResult } from "@athena/contracts";
import { HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";
import {
  chunkTexts,
  placeholdersOf,
  protectForDeepL,
  resolveDeepLEndpoint,
  restoreFromDeepL,
  toDeepLSourceLang,
  toDeepLTargetLang,
} from "./deeplFormat";

type DeepLResponse = {
  translations?: Array<{
    detected_source_language?: string;
    text?: string;
  }>;
};

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;

function providerError(statusText: string, message: string, status = 502) {
  return new HTTPError({ status, statusText, message });
}

async function postWithRetry(url: string, apiKey: string, body: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "authorization": `DeepL-Auth-Key ${apiKey}`,
        "content-type": "application/json",
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    // 429 = too many requests; 5xx = temporary DeepL failure. Back off and retry.
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= MAX_ATTEMPTS) {
      return response;
    }

    await response.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
  }
}

/**
 * Translates texts with the DeepL API (Free or Pro). Placeholders such as `{name}` are protected
 * with XML tag handling and verified on the way back.
 */
export async function translateWithDeepL(
  input: TranslationRequest,
): Promise<TranslationResult> {
  const config = useRuntimeConfig();
  const apiKey = String(config["deeplApiKey"] ?? "");
  const endpointOverride = String(config["deeplApiUrl"] ?? "");

  if (!apiKey) {
    throw providerError("TRANSLATION_NOT_CONFIGURED", "DeepL is not configured.", 500);
  }

  const url = `${resolveDeepLEndpoint(apiKey, endpointOverride || undefined)}/v2/translate`;
  const translations: string[] = [];
  let detectedLanguage: string | undefined;

  for (const batch of chunkTexts(input.texts)) {
    const response = await postWithRetry(url, apiKey, JSON.stringify({
      text: batch.map(protectForDeepL),
      source_lang: toDeepLSourceLang(input.source_locale),
      target_lang: toDeepLTargetLang(input.target_locale),
      tag_handling: "xml",
      ignore_tags: ["x"],
      preserve_formatting: true,
    }));

    if (!response.ok) {
      // DeepL error bodies describe the request, not the key, so they are safe to log.
      console.error("[translation] DeepL failed", {
        status: response.status,
        detail: (await response.text()).slice(0, 500),
      });

      if (response.status === 456) {
        throw providerError(
          "TRANSLATION_QUOTA_EXCEEDED",
          "The DeepL character quota for this billing period is used up.",
        );
      }

      throw providerError("TRANSLATION_PROVIDER_FAILED", "DeepL could not translate the request.");
    }

    const payload = (await response.json()) as DeepLResponse;
    if (!Array.isArray(payload.translations) || payload.translations.length !== batch.length) {
      throw providerError(
        "TRANSLATION_PROVIDER_INVALID_RESPONSE",
        "DeepL returned an unexpected response.",
      );
    }

    payload.translations.forEach((item, index) => {
      if (typeof item.text !== "string" || item.text.length === 0) {
        throw providerError(
          "TRANSLATION_PROVIDER_INVALID_RESPONSE",
          "DeepL returned an empty translation.",
        );
      }

      const text = restoreFromDeepL(item.text);
      const expected = placeholdersOf(batch[index]!).join("|");
      if (placeholdersOf(text).join("|") !== expected) {
        throw providerError(
          "TRANSLATION_PLACEHOLDER_MISMATCH",
          "DeepL changed a placeholder in the translation.",
        );
      }

      translations.push(text);
      detectedLanguage ??= item.detected_source_language?.toLowerCase();
    });
  }

  return {
    translations,
    ...(detectedLanguage
      ? { detected_language: detectedLanguage }
      : {}),
  };
}
