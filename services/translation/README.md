# @athena/translation-service

Internal translation gateway backed by **Azure Translator**.

Other services and the portal locale-sync job call this service instead of talking to Azure
directly. That keeps the provider key in one place and allows switching providers later.

## Azure setup

1. In the Azure portal, create a **Translator** resource.
2. Choose the **F0** free tier.
3. Copy **Key 1** and the resource **Region**.
4. Put them in `services/translation/.env`:

```bash
NITRO_AZURE_TRANSLATOR_KEY=<key>
NITRO_AZURE_TRANSLATOR_REGION=<region>
NITRO_AZURE_TRANSLATOR_ENDPOINT=https://api.cognitive.microsofttranslator.com
```

5. Start the service:

```bash
pnpm --filter @athena/translation-service dev
```

The service listens on `http://localhost:3007`.

## Endpoint

```http
POST /internal/v1/translations/translate
Content-Type: application/json

{
  "texts": ["Sign in", "Forgot password?"],
  "source_locale": "en",
  "target_locale": "fr"
}
```

Response:

```json
{
  "data": {
    "translations": ["Se connecter", "Mot de passe oublié ?"],
    "detected_language": "en"
  }
}
```

`detected_language` is optional. Azure may omit it when `from` is supplied.

## Reading the PowerShell response

PowerShell collapses nested arrays in the console. Use:

```powershell
$result.data.translations
$result | ConvertTo-Json -Depth 10
```

Or call Azure directly to verify the key and region:

```powershell
$key = "<key>"
$region = "<region>"
$endpoint = "https://api.cognitive.microsofttranslator.com"

Invoke-RestMethod `
  -Method Post `
  -Uri "$endpoint/translate?api-version=3.0&from=en&to=fr" `
  -Headers @{
    "Ocp-Apim-Subscription-Key" = $key
    "Ocp-Apim-Subscription-Region" = $region
  } `
  -ContentType "application/json" `
  -Body (@(@{ Text = "Sign in" }) | ConvertTo-Json)
```

Reference:
[Azure Translator REST quickstart](https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/quickstart/rest-api?tabs=nodejs).

The service batches requests to respect Azure's per-request character limit and returns translations
in the same order as the input.

## Production

Store the key and region as Worker secrets:

```bash
cd services/translation
pnpm exec wrangler secret put NITRO_AZURE_TRANSLATOR_KEY
pnpm exec wrangler secret put NITRO_AZURE_TRANSLATOR_REGION
```

Then bind the service to other Workers as `TRANSLATION`.

## Portal locale sync

The portal's `pnpm i18n:sync` calls this service. Start the translation service first, then run the
portal sync.
