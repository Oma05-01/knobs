# Knobs

Knobs is an evidence-backed model configuration and AI economics explorer.

## Getting started

```bash
npm run dev
```

Open http://localhost:3000.

## Main routes

- `/studio` â€” configure a model and inspect capability evidence.
- `/compare` â€” compare models and configurations.
- `/economics` â€” explore API usage and request costs.
- `/observatory` â€” inspect benchmarks, sources and methodology.

## Architecture

- `src/data` contains versioned model, benchmark, pricing, experiment and source datasets.
- `src/engines` contains pure calculation and compatibility logic.
- `src/store` contains shared client configuration state.
- `src/components` contains the interface.
- `docs/phase-1` contains the research baseline.

No API keys or database are required for the initial static-data release. Never place provider API keys in client-side code.
