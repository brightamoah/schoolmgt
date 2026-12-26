/**
 * Pure helpers for the DeepL provider. Kept free of Nitro imports so they can be unit tested.
 */

/** DeepL API Free keys end in `:fx` and must use the free endpoint. */
export function resolveDeepLEndpoint(apiKey: string, override?: string): string {
  if (override) {
    return override.replace(/\/$/, "");
  }

  return apiKey.endsWith(":fx")
    ? "https://api-free.deepl.com"
    : "https://api.deepl.com";
}

/** DeepL source languages are bare codes: `en-GB` → `EN`. */
export function toDeepLSourceLang(locale: string): string {
  return locale.split("-")[0]!.toUpperCase();
}

/**
 * DeepL target languages are upper case. English and Portuguese need a variant, so `en` and `pt`
 * get a default; any other tag keeps its region or script (`zh-Hans` → `ZH-HANS`).
 */
export function toDeepLTargetLang(locale: string): string {
  const tag = locale.toUpperCase();
  if (tag === "EN") {
    return "EN-GB";
  }
  if (tag === "PT") {
    return "PT-PT";
  }
  return tag;
}

/**
 * `{name}` interpolation placeholders and the `__ATHENA_PH_n__` tokens that `pnpm i18n:sync`
 * substitutes for them must come back unchanged.
 */
const PLACEHOLDER = /\{\w+\}|__ATHENA_PH_\d+__/g;
const IGNORE_TAG = "x";

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function unescapeXml(text: string): string {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

/**
 * Prepares text for DeepL XML tag handling: escapes markup characters and wraps every placeholder
 * in an ignored `<x>` tag so DeepL neither translates nor reorders its contents.
 */
export function protectForDeepL(text: string): string {
  return escapeXml(text).replace(PLACEHOLDER, match => `<${IGNORE_TAG}>${match}</${IGNORE_TAG}>`);
}

/** Reverses {@link protectForDeepL}. */
export function restoreFromDeepL(text: string): string {
  return unescapeXml(text.replace(/<\/?x>/g, ""));
}

/** Returns the placeholders in `text`, sorted, so input and output can be compared. */
export function placeholdersOf(text: string): string[] {
  return (text.match(PLACEHOLDER) ?? []).sort();
}

/** DeepL accepts at most 50 texts and a 128 KiB body per request; stay well inside both. */
export const DEEPL_MAX_BATCH_TEXTS = 50;
export const DEEPL_MAX_BATCH_CHARS = 30_000;

export function chunkTexts(
  texts: string[],
  maxTexts = DEEPL_MAX_BATCH_TEXTS,
  maxChars = DEEPL_MAX_BATCH_CHARS,
): string[][] {
  const batches: string[][] = [];
  let batch: string[] = [];
  let characters = 0;

  for (const text of texts) {
    const wouldOverflow = characters + text.length > maxChars;
    if (batch.length > 0 && (wouldOverflow || batch.length >= maxTexts)) {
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
