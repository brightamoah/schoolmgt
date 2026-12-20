import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");

if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const equals = line.indexOf("=");
    if (equals === -1) {
      continue;
    }

    const key = line.slice(0, equals).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) {
      continue;
    }

    const value = line
      .slice(equals + 1)
      .trim()
      .replace(/^["']|["']$/g, "");

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const localesDir = join(root, "i18n", "locales");
const sourceLocale = "en";
const targetLocales = ["fr", "es"];
const cachePath = join(root, "i18n", "translation-cache.json");
const checkOnly = process.argv.includes("--check");

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function flatten(value, prefix = "", output = {}) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix
        ? `${prefix}.${key}`
        : key, output);
    }
    return output;
  }

  output[prefix] = value;
  return output;
}

function buildFromCache(source, prefix, localeCache) {
  if (source && typeof source === "object" && !Array.isArray(source)) {
    const output = {};
    for (const [key, value] of Object.entries(source)) {
      const path = prefix
        ? `${prefix}.${key}`
        : key;
      output[key] = buildFromCache(value, path, localeCache);
    }
    return output;
  }

  const entry = localeCache[prefix];
  if (!entry) {
    throw new Error(`Missing generated translation for "${prefix}".`);
  }

  return entry.value;
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function protectPlaceholders(text) {
  const placeholders = [];
  const protectedText = text.replace(/\{(\w+)\}/g, (_, name) => {
    const token = `__ATHENA_PH_${placeholders.length}__`;
    placeholders.push({ token, value: `{${name}}` });
    return token;
  });

  return { text: protectedText, placeholders };
}

function restorePlaceholders(text, placeholders) {
  let result = text;
  for (const { token, value } of placeholders) {
    result = result.replaceAll(token, value);
  }
  return result;
}

const translationServiceUrl = (
  process.env["NUXT_TRANSLATION_SERVICE_URL"]
  ?? process.env["TRANSLATION_SERVICE_URL"]
  ?? "http://localhost:3007"
).replace(/\/$/, "");

const internalServiceToken = process.env["NUXT_INTERNAL_SERVICE_TOKEN"] ?? "";

async function translateBatch(texts, locale) {
  if (internalServiceToken.length < 32) {
    throw new Error("Set NUXT_INTERNAL_SERVICE_TOKEN (same value as the translation service) to run i18n:sync.");
  }

  const protectedTexts = texts.map(protectPlaceholders);
  const inputs = protectedTexts.map(item => item.text);

  let response;
  try {
    response = await fetch(`${translationServiceUrl}/internal/v1/translations/translate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-athena-internal-token": internalServiceToken,
      },
      body: JSON.stringify({
        texts: inputs,
        source_locale: "en",
        target_locale: locale,
      }),
    });
  }
  catch (error) {
    throw new Error(
      `Translation service is unavailable at ${translationServiceUrl}. `
      + "Start it with `pnpm --filter @athena/translation-service dev`.",
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new Error(
      `Translation service returned ${response.status}: ${await response.text()}`,
    );
  }

  const payload = await response.json();
  const outputs = payload?.data?.translations;

  if (!Array.isArray(outputs) || outputs.length !== inputs.length) {
    throw new Error("Translation service returned an unexpected response shape.");
  }

  return outputs.map((text, index) => {
    const restored = restorePlaceholders(text, protectedTexts[index]?.placeholders ?? []);
    if (restored.includes("__ATHENA_PH_")) {
      throw new Error(
        "The translation provider altered a placeholder token. "
        + "Check the generated translation manually or switch providers.",
      );
    }
    return restored;
  });
}

function chunk(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

const source = await readJson(join(localesDir, `${sourceLocale}.json`));
const sourceFlat = flatten(source);
const cacheExists = existsSync(cachePath);
const cache = cacheExists
  ? await readJson(cachePath)
  : {};

if (!cacheExists && checkOnly) {
  console.error("i18n: translation cache is missing. Run pnpm i18n:sync first.");
  process.exit(1);
}

const existing = {};
if (!cacheExists) {
  for (const locale of targetLocales) {
    const path = join(localesDir, `${locale}.json`);
    if (existsSync(path)) {
      existing[locale] = flatten(await readJson(path));
    }
  }
}

for (const locale of targetLocales) {
  cache[locale] ??= {};

  if (!cacheExists) {
    for (const [key, value] of Object.entries(sourceFlat)) {
      if (typeof value !== "string") {
        continue;
      }

      const current = existing[locale]?.[key];
      if (typeof current === "string") {
        cache[locale][key] = {
          sourceHash: hash(value),
          value: current,
        };
      }
    }
  }
}

const missing = [];
for (const locale of targetLocales) {
  for (const [key, value] of Object.entries(sourceFlat)) {
    if (typeof value !== "string") {
      throw new TypeError(`Locale value "${key}" must be a string.`);
    }

    const entry = cache[locale][key];
    if (!entry || entry.sourceHash !== hash(value)) {
      missing.push({ locale, key, value });
    }
  }
}

if (checkOnly) {
  const stale = [];
  for (const locale of targetLocales) {
    const path = join(localesDir, `${locale}.json`);
    if (!existsSync(path)) {
      stale.push(`${locale}.json is missing`);
      continue;
    }

    const current = flatten(await readJson(path));
    const expected = buildFromCache(source, "", cache[locale]);

    for (const [key, value] of Object.entries(flatten(expected))) {
      if (current[key] !== value) {
        stale.push(`${locale}.json:${key}`);
      }
    }
  }

  if (missing.length > 0 || stale.length > 0) {
    console.error("i18n: locale files are out of sync with en.json.");
    for (const item of missing.slice(0, 20)) {
      console.error(`  missing ${item.locale}.json:${item.key}`);
    }
    for (const item of stale.slice(0, 20)) {
      console.error(`  stale ${item}`);
    }
    console.error("Run pnpm i18n:sync to regenerate fr.json and es.json.");
    process.exit(1);
  }

  console.log("i18n: locale files are in sync.");
  process.exit(0);
}

if (missing.length > 0) {
  const byLocale = new Map();
  for (const item of missing) {
    const list = byLocale.get(item.locale) ?? [];
    list.push(item);
    byLocale.set(item.locale, list);
  }

  for (const [locale, items] of byLocale) {
    for (const batch of chunk(items, 40)) {
      const translations = await translateBatch(batch.map(item => item.value), locale);
      batch.forEach((item, index) => {
        const value = translations[index];
        if (typeof value !== "string" || value.length === 0) {
          throw new Error(`Empty translation for ${locale}.json:${item.key}`);
        }
        cache[locale][item.key] = {
          sourceHash: hash(item.value),
          value,
        };
      });
    }
  }

  console.log(`i18n: translated ${missing.length} string(s).`);
}

const sourceKeys = new Set(Object.keys(sourceFlat));
for (const locale of targetLocales) {
  for (const key of Object.keys(cache[locale])) {
    if (!sourceKeys.has(key)) {
      delete cache[locale][key];
    }
  }
}

for (const locale of targetLocales) {
  const output = buildFromCache(source, "", cache[locale]);
  await writeJson(join(localesDir, `${locale}.json`), output);
}

await writeJson(cachePath, cache);
console.log(`i18n: generated ${targetLocales.map(locale => `${locale}.json`).join(", ")}.`);
