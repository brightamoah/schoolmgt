# @athena/translation-service

Internal translation gateway backed by **DeepL** (API Free or Pro).

Other services and the portal locale-sync job call this service instead of talking to DeepL
directly. That keeps the provider key in one place; the provider code lives in
`src/utils/deepl.ts`, so a future switch touches only this service.

## DeepL setup

1. Create a **DeepL API Free** account at <https://www.deepl.com/pro-api>
   (500,000 characters a month; a card is needed to verify the account, Free is not charged).
2. In **Account → API Keys**, copy the key. Free keys end in `:fx`.
3. Put it in `services/translation/.env`:

```bash
NITRO_DEEPL_API_KEY=<key>:fx
# Optional. Derived from the key when empty (":fx" → https://api-free.deepl.com).
NITRO_DEEPL_API_URL=
```

4. Start the service:

```bash
pnpm --filter @athena/translation-service dev
```

The service listens on `http://localhost:3007`.

## Privacy

On API Free, DeepL may keep and use submitted text to improve its models. Send **UI strings only**:
no learner data and no tenant-authored content. Move to DeepL API Pro (which does not keep text)
before translating tenant content. Request bodies are never logged.

## Endpoint

Every `/internal/**` call needs the `x-athena-internal-token` header.

```http
POST /internal/v1/translations/translate
Content-Type: application/json
x-athena-internal-token: <NITRO_INTERNAL_SERVICE_TOKEN>

{
  "texts": ["Sign in", "Welcome to {tenant}"],
  "source_locale": "en",
  "target_locale": "fr"
}
```

Response:

```json
{
  "data": {
    "translations": ["Se connecter", "Bienvenue sur {tenant}"],
    "detected_language": "en"
  }
}
```

## How it works

- Texts are sent in batches of up to 50 (DeepL's limit) and returned in input order.
- `{name}` placeholders and the `__ATHENA_PH_n__` tokens used by `pnpm i18n:sync` are wrapped in an
  ignored XML tag, so DeepL neither translates nor drops them. A response that changes a placeholder
  is rejected with `TRANSLATION_PLACEHOLDER_MISMATCH`.
- `en` targets map to `EN-GB` and `pt` to `PT-PT`, because DeepL needs a variant for those.
- 429 and 5xx responses are retried twice with back-off.

| Error (`statusText`)                 | Meaning                                         |
| --------------------------------------- | ----------------------------------------------- |
| `TRANSLATION_PROVIDER_FAILED`           | DeepL rejected the call (403 = wrong key)       |
| `TRANSLATION_QUOTA_EXCEEDED`            | The monthly character quota is used up (456)    |
| `TRANSLATION_PLACEHOLDER_MISMATCH`      | DeepL altered a placeholder                     |
| `TRANSLATION_PROVIDER_INVALID_RESPONSE` | DeepL returned an unexpected body               |

Check the key directly:

```bash
curl -X POST https://api-free.deepl.com/v2/translate \
  -H "Authorization: DeepL-Auth-Key $NITRO_DEEPL_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text":["Sign in"],"target_lang":"FR"}'
```

## Production

Store the key as a Worker secret:

```bash
cd services/translation
pnpm exec wrangler secret put NITRO_DEEPL_API_KEY
```

Then bind the service to other Workers as `TRANSLATION`.

## Portal locale sync

The portal's `pnpm i18n:sync` calls this service. Start the translation service first, then run the
portal sync.
