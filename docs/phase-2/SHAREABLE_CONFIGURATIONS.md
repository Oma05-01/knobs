# Phase 2.5 — Shareable Studio Configurations

## Purpose

Share a reproducible, validated model configuration through a URL without transmitting prompts, credentials, usage telemetry or local workload assumptions.

## URL format

The Studio adds one query parameter:

`?scenario=<base64url-encoded-UTF-8-JSON>`

The payload schema is versioned:

```json
{
  "schemaVersion": 1,
  "configuration": {
    "modelId": "gpt-6.2-astra",
    "apiSurface": "responses",
    "maxOutputTokens": 8000,
    "reasoningEffort": "high",
    "reasoningMode": "pro",
    "enabledTools": ["web_search"],
    "backgroundExecution": false
  }
}
```

The payload is base64url-encoded for URL safety, not encrypted. It contains no secrets and must be treated as public information.

## Deliberately excluded fields

- Input token estimate.
- Estimated input, cached input, cache-write and output usage.
- Reported reasoning-token telemetry.
- Tool usage counts and prior quota usage.
- Monthly request volume.
- Prompts, completions, API keys or provider request identifiers.

These are local workload assumptions or telemetry, not model configuration. Opening a shared URL retains the recipient's local usage and monthly-volume assumptions.

## Validation and restoration

1. Enforce a maximum encoded payload length of 6,000 characters.
2. Decode base64url as UTF-8 and parse JSON.
3. Validate the strict, versioned Zod schema; unknown fields are rejected.
4. Resolve the exact model ID and run the provider compatibility resolver.
5. Before applying, re-check compatibility against the recipient's current local input-token estimate.
6. Apply all configuration fields atomically only if validation succeeds. Otherwise leave current state unchanged and expose the returned issue.

The compatibility check in the decoder uses zero estimated input tokens because that field is intentionally excluded. The store performs the final check using the recipient's current local usage estimate, so a share URL cannot silently override local workload assumptions or force an invalid context configuration.

## API

- `encodeStudioScenario(configuration)` validates and produces the payload.
- `decodeStudioScenario(encoded)` returns a discriminated success/error result.
- `buildStudioShareUrl(currentUrl, configuration)` replaces the existing `scenario` parameter while preserving unrelated query parameters and the fragment.
- `readStudioScenarioFromUrl(url)` extracts and validates a scenario.
- `useStudioStore.getState().applySharedConfiguration(configuration)` applies a decoded configuration atomically after revalidation.

The serialization functions are pure. A client component can pass `window.location.href` to `buildStudioShareUrl`, then copy or share the returned URL. Clipboard and browser UI interactions are kept out of the domain engine.

## Security and privacy

Base64url is encoding only, not encryption. Never include secrets, private prompts, user data or raw model outputs. Shared URLs may be recorded by browser history, analytics, referrer logs or messaging systems. If richer private scenarios are introduced later, they will require a separate server-side sharing mechanism and access controls.
