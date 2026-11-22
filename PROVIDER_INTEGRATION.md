# Provider Integration Guide
**Phase:** 2  
**Last Updated:** 2026-11-22

---

## 1. Interface Contract (`IGoldPriceProvider`)

```typescript
interface IGoldPriceProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  fetchSpotPriceUSD(options?: FetchOptions): Promise<ProviderFetchResult>;
  checkHealth(): Promise<ProviderHealthStatus>;
}
```

Both `GoldAPIProvider` and `MetalsAPIProvider` implement this exact interface.

## 2. Security Guarantees

- API keys read exclusively from `process.env.GOLDAPI_KEY` and `process.env.METALS_API_KEY`
- Keys are **never** logged, never included in error messages, never passed to client
- All network calls are strictly server-side (Next.js Route Handlers)
- `AbortController` enforces timeout (default: 5000ms)

## 3. Error Classification

| `errorCode` | Trigger |
|---|---|
| `NOT_CONFIGURED` | Environment variable missing or empty |
| `TIMEOUT` | AbortController fires after `timeoutMs` |
| `AUTH_FAILED` | HTTP 401 / 403 from upstream |
| `RATE_LIMITED` | HTTP 429 from upstream |
| `SCHEMA_ERROR` | JSON parse failure or Zod validation failure |
| `NETWORK_ERROR` | Fetch threw (DNS, connection reset, etc.) |
| `UNAVAILABLE` | 5xx or unexpected non-OK status |

## 4. Response Validation

All provider responses are validated with **Zod schemas** (`src/providers/schemas.ts`) before any data reaches the pricing engine. Schema failures produce a `SCHEMA_ERROR` result with the original raw payload preserved for auditing.

## 5. Provider Status: NOT CONFIGURED

Both providers currently return `NOT_CONFIGURED` because no API keys are present in the environment. The integration structure, schema validation, error classification, and mocked HTTP test coverage are all complete and production-ready.

**To activate:**
```bash
# .env.local
GOLDAPI_KEY=your_goldapi_key_here
METALS_API_KEY=your_metals_api_key_here
```

## 6. GoldAPI.io Response Schema (Validated Fields)

| Field | Type | Required |
|---|---|---|
| `timestamp` | integer (Unix epoch) | ✅ |
| `metal` | string | ✅ |
| `currency` | string | ✅ |
| `price` | positive finite number | ✅ |
| `price_gram_24k` | number | optional |
| `ask`, `bid` | number | optional |

> **Note:** We use our own engine to calculate per-gram prices from the raw spot ounce price. We do NOT blindly use `price_gram_21k` from GoldAPI as the engine reference.

## 7. Metals-API Rate Derivation

The backup provider quotes in multiple formats. The adapter resolves USD spot in this priority order:
1. `rates.USDXAU` — direct USD-per-ounce rate
2. `rates.USD` when `base = 'XAU'` — USD price of one ounce
3. `1 / rates.XAU` — inverted fraction (ounces per dollar → dollars per ounce)
