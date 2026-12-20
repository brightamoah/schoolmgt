# Portal translations

English is the only authored locale.

```text
i18n/locales/en.json               source of truth (edit this)
i18n/locales/fr.json               generated
i18n/locales/es.json               generated
i18n/translation-cache.json        generated translation memory
```

Do not hand-edit `fr.json` or `es.json`. Change `en.json`, then run:

```bash
pnpm i18n:sync
```

The sync script translates only new or changed English strings and reuses the committed
translation cache for everything else.

## Translation service

`pnpm i18n:sync` calls the internal translation service. Start it first:

```bash
pnpm --filter @athena/translation-service dev
```

The service uses Azure Translator. Configure it in `services/translation/.env`:

```bash
NITRO_AZURE_TRANSLATOR_KEY=...
NITRO_AZURE_TRANSLATOR_REGION=westeurope
NITRO_AZURE_TRANSLATOR_ENDPOINT=https://api.cognitive.microsofttranslator.com
```

The portal points at it with:

```bash
NUXT_TRANSLATION_SERVICE_URL=http://localhost:3007
```

See [the translation service README](../../../services/translation/README.md) for Azure setup.

## Regenerating locale files

Deleting `fr.json` and `es.json` and running `pnpm i18n:sync` regenerates them **without calling the
translation service** as long as `translation-cache.json` still matches `en.json`.

If you also delete `translation-cache.json`, there is nothing left to generate from, so the
translation service and Azure Translator are required. Removing only the cache while keeping the
generated locale files rebuilds the cache from those files.

## CI and builds

```bash
pnpm i18n:check
```

This fails when `en.json` changes without regenerating `fr.json` and `es.json`, or when a generated
file or the cache is missing. The portal build runs the same check, and CI runs it before lint and
typechecking.

## Nuxt UI strings

Nuxt UI component labels, date formats and accessibility strings come from Nuxt UI's own locale
bundle via `UApp` and `@nuxtjs/i18n`. They are not part of these JSON files. The JSON files cover
Athena's application copy.
