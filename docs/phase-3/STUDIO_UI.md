# Phase 3.1 — Studio interface foundation

## Scope

This slice establishes the Knobs visual system and turns `/studio` into the first working product surface. Compare, Economics and Observatory receive a shared, intentionally non-interactive route shell until their own build slices are implemented.

## Interaction model

- The model selector reads directly from the registered providers and models.
- API surfaces, reasoning effort, reasoning mode and available tools are derived from the selected model's registry entry.
- The output ceiling is a model configuration setting. Average input/output tokens and monthly request volume are local workload assumptions. The Google long-decode range is exposed separately from the synchronous output ceiling and compatibility remains subject to the background-execution requirement.
- Rotary controls support pointer drag and keyboard arrows, Page Up/Down, Home and End. Their response is logarithmic for wide token ranges so small values remain adjustable. If a retained local workload value falls outside a newly selected model's range, the dial stays accessible and allows the value to be brought back into range without silently rewriting the estimate.
- The configuration status is derived by the existing compatibility resolver.
- Request and monthly spend are derived by the existing pricing engine. They are explicitly labelled estimates.
- Capability rows only indicate whether dimension-specific published observations exist. Contextual/composite results remain separate and preserve the publisher's model name, reported configuration, version and source link.
- No latency, reliability or configuration-induced capability change is invented. The UI states when a measurement is absent.
- Share setup copies a versioned scenario URL. Opening a Studio URL containing `scenario` restores the model settings while retaining local workload assumptions.

## Visual system

The interface uses a dark graphite console, muted hardware markings and amber control highlights. Panel borders, restrained ambient light, dial detents, metal-like radial gradients and short motion transitions provide tactile feedback without turning the UI into a decorative dashboard. Reduced-motion preferences are respected, and keyboard/focus states remain visible.

## Files

- `src/components/layout/app-shell.tsx` — product navigation and route transitions
- `src/components/layout/module-placeholder.tsx` — honest not-yet-built module pages
- `src/components/knobs/rotary-control.tsx` — reusable accessible rotary control
- `src/components/studio/studio-workspace.tsx` — model-aware Studio UI and share URL wiring
- `src/app/globals.css` — Knobs design system and responsive styling
- `src/app/layout.tsx` — metadata, fonts and application shell
- `src/app/page.tsx` — redirects to Studio

## Local verification

Run the existing project checks after copying the patch:

```powershell
npm run test
npm run lint
npm run build
```

Then run `npm run dev` and exercise the model selector, API selector, reasoning controls, output ceiling dial, tool toggles, workload dials, share link and scenario restore. Check both desktop and narrow mobile widths. No dependency changes are required.
