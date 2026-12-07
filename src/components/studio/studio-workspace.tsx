"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "lucide-react";
import { RotaryControl } from "../knobs/rotary-control";
import { getModelById, getModelControlAvailability, modelRegistry } from "../../engines/model-registry";
import { readStudioScenarioFromUrl, buildStudioShareUrl } from "../../engines/scenario-serialization";
import { useStudioSnapshot } from "../../hooks/use-studio-snapshot";
import { useStudioStore } from "../../store/studio-store";
import type { ModelControlId } from "../../types/model";
import type { CapabilityEvidence } from "../../types/capability";
import type { StudioConfiguration } from "../../types/studio";

const API_LABELS: Record<string, string> = {
  responses: "Responses API",
  chat_completions: "Chat Completions",
  messages: "Messages API",
  interactions: "Interactions API",
};

const TOOL_LABELS: Record<string, string> = {
  functions: "Function calling",
  web_search: "Web search",
  file_search: "File search",
  computer_use: "Computer use",
  tool_use: "Tool use",
  code_execution: "Code execution",
  function_calling: "Function calling",
  google_maps_grounding: "Maps grounding",
  google_search_grounding: "Search grounding",
  tool_retrieval_preview: "Tool retrieval",
  url_context: "URL context",
};

const SAMPLING_CONTROLS: ModelControlId[] = ["temperature", "topP", "topK"];

function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 2)}m`;
  if (value >= 10_000) return `${Math.round(value / 1_000)}k`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return Math.round(value).toLocaleString("en-US");
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    // Preserve useful precision for small per-request costs (for example $0.01408).
    maximumFractionDigits: value > 0 && value < 1 ? 6 : 2,
  }).format(value);
}

function formatDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(parsed);
}

function titleCase(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SamplingSupport({ modelId }: { modelId: string }) {
  const model = getModelById(modelId);
  if (!model) return null;

  return (
    <details className="support-details">
      <summary>
        Parameter support <ChevronDown size={14} />
      </summary>
      <div className="support-list">
        {SAMPLING_CONTROLS.map((controlId) => {
          const availability = getModelControlAvailability(model, controlId);
          return (
            <div className="support-row" key={controlId}>
              <span>{titleCase(controlId)}</span>
              <span className={`support-status support-${availability.status}`}>
                {availability.status === "supported" ? "Documented" : availability.status === "unsupported" ? "Unsupported" : "Unverified"}
              </span>
              <p>{availability.explanation}</p>
            </div>
          );
        })}
      </div>
    </details>
  );
}

function EvidenceItem({ evidence }: { evidence: CapabilityEvidence }) {
  return (
    <article className="evidence-record">
      <div className="evidence-record-top">
        <span className="evidence-publisher">{evidence.publisher}</span>
        <span className="evidence-date">{formatDate(evidence.publishedAt)}</span>
      </div>
      <h4>{evidence.benchmarkName}</h4>
      <div className="evidence-score-line">
        <strong>{evidence.score.toLocaleString("en-US", { maximumFractionDigits: 2 })}</strong>
        <span>{evidence.scoreUnit.replaceAll("_", " ")}</span>
        <span className="evidence-version">{evidence.benchmarkVersionAsReported}</span>
      </div>
      <p>
        Reported as <strong>{evidence.modelNameAsReported}</strong> with configuration <strong>{evidence.configurationAsReported}</strong>.
        {evidence.classification === "agent_system" && " This evaluates a model-plus-agent system, not the model alone."}
      </p>
      <a href={evidence.sourceUrl} target="_blank" rel="noreferrer" className="text-link">
        View source <ExternalLink size={12} />
      </a>
    </article>
  );
}

export function StudioWorkspace() {
  const configuration = useStudioStore((state) => state.configuration);
  const estimatedUsage = useStudioStore((state) => state.estimatedUsage);
  const requestsPerMonth = useStudioStore((state) => state.requestsPerMonth);
  const setModel = useStudioStore((state) => state.setModel);
  const updateConfiguration = useStudioStore((state) => state.updateConfiguration);
  const setReasoningEffort = useStudioStore((state) => state.setReasoningEffort);
  const setReasoningMode = useStudioStore((state) => state.setReasoningMode);
  const setEstimatedUsage = useStudioStore((state) => state.setEstimatedUsage);
  const setRequestsPerMonth = useStudioStore((state) => state.setRequestsPerMonth);
  const applySharedConfiguration = useStudioStore((state) => state.applySharedConfiguration);
  const reset = useStudioStore((state) => state.reset);
  const snapshot = useStudioSnapshot();
  const reduceMotion = useReducedMotion();
  const [mobileView, setMobileView] = useState<"model" | "usage" | "evidence">("model");

  const selectMobileView = (view: "model" | "usage" | "evidence") => {
    // Keep the user's scroll position. The section switcher is sticky on phones,
    // so changing views should not create an unexpected jump to the page top.
    setMobileView(view);
  };

  const notice = useStudioStore((state) => state.scenarioNotice);
  const publishScenarioNotice = useStudioStore(
    (state) => state.publishScenarioNotice,
  );
  const restoredFromUrl = useRef(false);
  const model = useMemo(() => getModelById(configuration.modelId), [configuration.modelId]);
  const provider = modelRegistry.providers.find((item) => item.id === model?.providerId);

  useEffect(() => {
    if (restoredFromUrl.current) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("scenario")) return;
    restoredFromUrl.current = true;

    const decoded = readStudioScenarioFromUrl(url.toString());
    if (!decoded.ok) {
      publishScenarioNotice({ tone: "warning", message: decoded.message });
      return;
    }

    const result = applySharedConfiguration(decoded.scenario.configuration);
    if (result.ok) {
      publishScenarioNotice({ tone: "success", message: "Shared model configuration loaded. Workload assumptions remain local to this browser." });
    } else {
      publishScenarioNotice({ tone: "warning", message: result.issues.map((issue) => issue.message).join(" ") });
    }
  }, [applySharedConfiguration, publishScenarioNotice]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => publishScenarioNotice(null), 5_200);
    return () => window.clearTimeout(timeout);
  }, [notice, publishScenarioNotice]);

  if (!model) {
    return (
      <main className="studio-page">
        <section className="surface-panel error-panel">
          <AlertTriangle size={22} />
          <h1>Model registry mismatch</h1>
          <p>The selected model is not present in the current registry snapshot. Reset the Studio to restore its default configuration.</p>
          <button className="button-primary" onClick={reset} type="button"><RotateCcw size={14} /> Reset Studio</button>
        </section>
      </main>
    );
  }

  const inputLimit = model.maxInputTokens ?? model.contextWindowTokens;
  const currentInputCeiling = Math.max(128, inputLimit - estimatedUsage.cachedInputTokens - estimatedUsage.cacheWriteTokens);
  const outputCeiling = configuration.maxOutputTokens ?? model.maxOutputTokens;
  const outputControlLimit = model.longDecodeMaxOutputTokens ?? model.maxOutputTokens;
  const effortValue = configuration.reasoningEffort ?? "auto";
  const effortOptions = ["auto", ...model.reasoning.levels];
  const reasoningModes = model.reasoning.modes ?? [];
  const outputEstimateExceedsCeiling = estimatedUsage.outputTokens > outputCeiling;
  const evidenceProfile = snapshot.capabilityProfile;
  const contextualEvidence = evidenceProfile?.contextualEvidence ?? [];
  const agentEvidence = evidenceProfile?.agentSystemEvidence ?? [];
  const supplementaryEvidence = evidenceProfile?.supplementaryEvidence ?? [];
  const historicalEvidence = evidenceProfile?.historicalEvidence ?? [];
  const totalEvidence = evidenceProfile
    ? evidenceProfile.dimensions.reduce((sum, item) => sum + item.evidence.length, 0)
      + contextualEvidence.length + agentEvidence.length + supplementaryEvidence.length + historicalEvidence.length
    : 0;
  const measuredDimensions = evidenceProfile?.dimensions.filter((item) => item.status === "published_evidence_available").length ?? 0;

  const onModelChange = (modelId: string) => {
    if (setModel(modelId)) {
      publishScenarioNotice({ tone: "success", message: "Model changed. Workload assumptions were kept; model-specific controls were reset." });
    }
  };

  const onToolToggle = (toolId: string) => {
    const enabledTools = configuration.enabledTools.includes(toolId)
      ? configuration.enabledTools.filter((item) => item !== toolId)
      : [...configuration.enabledTools, toolId];
    updateConfiguration({ enabledTools });
  };

  const onShare = async () => {
    try {
      const shareUrl = buildStudioShareUrl(window.location.href, configuration);
      await navigator.clipboard.writeText(shareUrl);
      publishScenarioNotice({ tone: "success", message: "Scenario link copied. It includes model settings, not your workload assumptions." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Clipboard access was unavailable.";
      publishScenarioNotice({ tone: "warning", message: `Could not copy the scenario link. ${message}` });
    }
  };

  const onReset = () => {
    reset();
    publishScenarioNotice({ tone: "success", message: "Studio returned to its default configuration." });
  };

  return (
    <main className="studio-page" data-mobile-view={mobileView}>
      <div className="studio-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> MODEL STUDIO <span className="eyebrow-divider">/</span> 01</div>
          <h1>Tune the model.<br /><em>See the trade-offs.</em></h1>
          <p className="studio-lede">Adjust model settings and see what each setup could cost.</p>
        </div>
        <div className="heading-actions">
          <div className="snapshot-stamp">
            <span>REGISTRY SNAPSHOT</span>
            <strong>{modelRegistry.snapshotDate}</strong>
          </div>
          <button className="button-quiet" onClick={onReset} type="button"><RotateCcw size={14} /> Reset</button>
          <button className="button-primary" onClick={onShare} type="button"><Copy size={14} /> Share setup</button>
        </div>
      </div>

      {notice && (
        <motion.div
          className={`notice notice-${notice.tone}`}
          role="status"
          initial={reduceMotion ? false : { opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
        >
          {notice.tone === "success" ? <Check size={15} /> : <AlertTriangle size={15} />}
          <span>{notice.message}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => publishScenarioNotice(null)}>×</button>
        </motion.div>
      )}

      <nav className="studio-mobile-tabs" aria-label="Studio sections">
        <button type="button" aria-pressed={mobileView === "model"} onClick={() => selectMobileView("model")}>Model</button>
        <button type="button" aria-pressed={mobileView === "usage"} onClick={() => selectMobileView("usage")}>Usage</button>
        <button type="button" aria-pressed={mobileView === "evidence"} onClick={() => selectMobileView("evidence")}>Evidence</button>
      </nav>

      <section className="surface-panel mobile-model-panel" aria-label="Model configuration">
        <div className="mobile-panel-heading">
          <div>
            <span className="mobile-overline">START HERE</span>
            <h2>Choose your model</h2>
            <p>Pick a model, then adjust how much reasoning effort it uses.</p>
          </div>
          <span className="mobile-model-provider">{provider?.displayName ?? model.providerName}</span>
        </div>

        <label className="mobile-model-select">
          <span className="mobile-field-label">MODEL</span>
          <span className="select-wrap select-model-wrap">
            <select value={model.id} onChange={(event) => onModelChange(event.target.value)} aria-label="Select model">
              {modelRegistry.providers.map((item) => (
                <optgroup label={item.displayName} key={item.id}>
                  {item.models.map((providerModel) => (
                    <option key={providerModel.id} value={providerModel.id}>{providerModel.displayName}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown size={15} />
          </span>
          <span className="mobile-model-meta">
            <span>{formatTokens(model.contextWindowTokens)} context</span>
            <i />
            <span>Up to {formatTokens(model.maxOutputTokens)} output</span>
            {provider?.documentationUrl && (
              <a href={provider.documentationUrl} target="_blank" rel="noreferrer">Provider details <ExternalLink size={11} /></a>
            )}
          </span>
        </label>

        <div className="mobile-primary-control">
          <div className="mobile-control-heading">
            <div>
              <span className="mobile-field-label">REASONING EFFORT</span>
              <p>How much effort the model may spend working through a task.</p>
            </div>
            <span className="mobile-current-value">{effortValue === "auto" ? "Auto" : titleCase(effortValue)}</span>
          </div>
          <div className="effort-selector effort-selector-mobile" role="group" aria-label="Reasoning effort">
            {effortOptions.map((effort) => (
              <button
                className={effortValue === effort ? "is-selected" : ""}
                type="button"
                key={effort}
                onClick={() => setReasoningEffort(effort === "auto" ? undefined : effort)}
                aria-pressed={effortValue === effort}
              >
                {effort === "auto" ? "Auto" : titleCase(effort)}
              </button>
            ))}
          </div>
          <p className="mobile-control-note">Effort settings are provider-specific. They don&apos;t guarantee a fixed number of reasoning tokens.</p>
        </div>

        <div className="mobile-output-control">
          <div className="mobile-output-copy">
            <span className="mobile-field-label">RESPONSE LIMIT</span>
            <small>Maximum response size per request.</small>
          </div>
          <RotaryControl
            label="Response limit"
            value={outputCeiling}
            min={128}
            max={outputControlLimit}
            step={outputControlLimit > model.maxOutputTokens ? 256 : 128}
            formatter={formatTokens}
            onChange={(value) => updateConfiguration({ maxOutputTokens: value })}
            size="small"
          />
        </div>

        <div className={`mobile-compatibility${snapshot.compatibility.ok ? " is-valid" : " is-warning"}`}>
          <span className="mobile-compatibility-icon">
            {snapshot.compatibility.ok ? <Check size={15} /> : <AlertTriangle size={15} />}
          </span>
          <span className="mobile-compatibility-copy">
            <strong>{snapshot.compatibility.ok ? "Settings look compatible" : "A setting needs attention"}</strong>
            <small>{snapshot.compatibility.ok ? "No known conflicts for this model and API." : `${snapshot.compatibility.issues.length} compatibility issue${snapshot.compatibility.issues.length === 1 ? "" : "s"} to review.`}</small>
          </span>
          {!snapshot.compatibility.ok && (
            <details className="mobile-compatibility-details">
              <summary>Review</summary>
              <ul className="issue-list">
                {snapshot.compatibility.issues.map((issue, index) => (
                  <li key={`${issue.field}-${index}`}><strong>{titleCase(issue.field)}:</strong> {issue.message}</li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <details className="mobile-advanced-settings">
          <summary>
            <span><SlidersHorizontal size={15} /> More settings</span>
            <span className="mobile-advanced-summary">API, tools and model limits <ChevronDown size={15} /></span>
          </summary>
          <div className="mobile-advanced-content">
            <label className="field-block">
              <span className="field-label">API SURFACE</span>
              <span className="select-wrap">
                <select
                  value={configuration.apiSurface ?? model.recommendedApiSurface}
                  onChange={(event) => updateConfiguration({ apiSurface: event.target.value as NonNullable<StudioConfiguration["apiSurface"]> })}
                  aria-label="Select API surface"
                >
                  {model.apiSurfaces.map((surface) => <option value={surface} key={surface}>{API_LABELS[surface] ?? surface}</option>)}
                </select>
                <ChevronDown size={15} />
              </span>
              <span className="field-footnote">{model.apiSurfaces.length} supported surface{model.apiSurfaces.length === 1 ? "" : "s"} for this model</span>
            </label>

            {reasoningModes.length > 0 && (
              <div className="mobile-advanced-field">
                <span className="field-label">REASONING MODE</span>
                <div className="mode-switch" role="group" aria-label="Reasoning mode">
                  <button
                    type="button"
                    className={!configuration.reasoningMode ? "is-selected" : ""}
                    onClick={() => setReasoningMode(undefined)}
                    aria-pressed={!configuration.reasoningMode}
                  >Default</button>
                  {reasoningModes.map((mode) => (
                    <button
                      type="button"
                      key={mode}
                      className={configuration.reasoningMode === mode ? "is-selected" : ""}
                      onClick={() => setReasoningMode(mode)}
                      aria-pressed={configuration.reasoningMode === mode}
                    >{titleCase(mode)}</button>
                  ))}
                </div>
              </div>
            )}

            {model.longDecodeMaxOutputTokens && (
              <button
                type="button"
                className={`background-switch${configuration.backgroundExecution ? " is-enabled" : ""}`}
                aria-pressed={configuration.backgroundExecution}
                onClick={() => updateConfiguration({ backgroundExecution: !configuration.backgroundExecution })}
              >
                <span className="background-switch-led"><Zap size={12} /></span>
                <span className="background-copy"><strong>Background execution</strong><small>Required above {formatTokens(model.maxOutputTokens)} output tokens.</small></span>
                <span className="background-state">{configuration.backgroundExecution ? "ON" : "OFF"}</span>
              </button>
            )}

            <SamplingSupport modelId={model.id} />

            <details className="mobile-model-specs">
              <summary>Model limits and details <ChevronDown size={13} /></summary>
              <div className="spec-strip" aria-label="Model limits">
                <div className="spec-cell"><span>CONTEXT WINDOW</span><strong>{formatTokens(model.contextWindowTokens)}</strong></div>
                <div className="spec-cell"><span>MAX INPUT</span><strong>{model.maxInputTokens ? formatTokens(model.maxInputTokens) : "Unified"}</strong></div>
                <div className="spec-cell"><span>{model.longDecodeMaxOutputTokens ? "SYNC OUTPUT" : "MAX OUTPUT"}</span><strong>{formatTokens(model.maxOutputTokens)}</strong></div>
                <div className="spec-cell spec-provider"><span>PROVIDER</span><strong>{model.providerName}</strong></div>
              </div>
            </details>

            <details className="toolchain-details">
              <summary className="toolchain-summary">
                <span>TOOLS AND CONNECTED CAPABILITIES</span>
                <strong>{configuration.enabledTools.length} enabled / {model.tools.length} available</strong>
                <ChevronDown size={14} />
              </summary>
              <div className="toolchain-content">
                <p className="toolchain-note"><Info size={13} /> Tools extend a model workflow; they don&apos;t change the base model. Some tools require a specific API surface.</p>
                {model.tools.length > 0 ? (
                  <div className="tool-grid">
                    {model.tools.map((toolId) => {
                      const enabled = configuration.enabledTools.includes(toolId);
                      return (
                        <button
                          type="button"
                          className={`tool-switch${enabled ? " is-enabled" : ""}`}
                          key={toolId}
                          aria-pressed={enabled}
                          onClick={() => onToolToggle(toolId)}
                        >
                          <span className="tool-switch-indicator">{enabled ? <Check size={11} /> : <span />}</span>
                          <span>{TOOL_LABELS[toolId] ?? titleCase(toolId)}</span>
                          <span className="tool-switch-state">{enabled ? "ON" : "OFF"}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="empty-inline">No tools are listed for this model in the current registry snapshot.</p>
                )}
              </div>
            </details>
          </div>
        </details>
      </section>

      <div className="studio-layout">
        <section className="surface-panel console-panel">
          <div className="panel-topline">
            <div className="panel-index"><span className="panel-led" /> MODEL SETTINGS</div>
            <div className="panel-topline-right">CONFIGURATION <span>V1.0</span></div>
          </div>

          <div className="model-picker-row">
            <label className="field-block model-field">
              <span className="field-label">MODEL / PROVIDER</span>
              <span className="select-wrap select-model-wrap">
                <select value={model.id} onChange={(event) => onModelChange(event.target.value)} aria-label="Select model">
                  {modelRegistry.providers.map((item) => (
                    <optgroup label={item.displayName} key={item.id}>
                      {item.models.map((providerModel) => (
                        <option key={providerModel.id} value={providerModel.id}>{providerModel.displayName}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown size={15} />
              </span>
              <span className="field-footnote">{model.lifecycle.toUpperCase()} · {provider?.displayName ?? model.providerName}{provider?.documentationUrl && <> · <a href={provider.documentationUrl} target="_blank" rel="noreferrer">Provider docs <ExternalLink size={10} /></a></>}</span>
            </label>

            <label className="field-block api-field">
              <span className="field-label">API SURFACE</span>
              <span className="select-wrap">
                <select
                  value={configuration.apiSurface ?? model.recommendedApiSurface}
                  onChange={(event) => updateConfiguration({ apiSurface: event.target.value as NonNullable<StudioConfiguration["apiSurface"]> })}
                  aria-label="Select API surface"
                >
                  {model.apiSurfaces.map((surface) => <option value={surface} key={surface}>{API_LABELS[surface] ?? surface}</option>)}
                </select>
                <ChevronDown size={15} />
              </span>
              <span className="field-footnote">{model.apiSurfaces.length} supported surface{model.apiSurfaces.length === 1 ? "" : "s"}</span>
            </label>
          </div>

          <div className="spec-strip" aria-label="Model limits">
            <div className="spec-cell">
              <span>CONTEXT WINDOW</span>
              <strong>{formatTokens(model.contextWindowTokens)}</strong>
            </div>
            <div className="spec-cell">
              <span>MAX INPUT</span>
              <strong>{model.maxInputTokens ? formatTokens(model.maxInputTokens) : "Unified"}</strong>
            </div>
            <div className="spec-cell">
              <span>{model.longDecodeMaxOutputTokens ? "SYNC OUTPUT" : "MAX OUTPUT"}</span>
              <strong>{formatTokens(model.maxOutputTokens)}</strong>
            </div>
            <div className="spec-cell spec-provider">
              <span>PROVIDER</span>
              <strong>{model.providerName}</strong>
            </div>
          </div>

          <div className="console-divider"><span>INFERENCE ENGINE</span><i /></div>

          <div className="inference-grid">
            <div className="inference-control">
              <div className="control-title-row">
                <div>
                  <span className="field-label">REASONING EFFORT</span>
                  <p className="control-description">Provider-defined effort level. Not a guaranteed token budget.</p>
                </div>
                <span className="control-live-tag">MODEL CONTROL</span>
              </div>
              <div className="effort-dial-row">
                <div
                  className="effort-indicator"
                  aria-hidden="true"
                  style={{ "--effort-angle": `${Math.max(0, effortOptions.indexOf(effortValue)) * (90 / Math.max(1, effortOptions.length - 1))}deg` } as CSSProperties}
                >
                  <span className="effort-indicator-core"><Sparkles size={19} /></span>
                </div>
                <div className="effort-selector-wrap">
                  <div className="effort-selector" role="group" aria-label="Reasoning effort">
                    {effortOptions.map((effort) => (
                      <button
                        className={effortValue === effort ? "is-selected" : ""}
                        type="button"
                        key={effort}
                        onClick={() => setReasoningEffort(effort === "auto" ? undefined : effort)}
                        aria-pressed={effortValue === effort}
                      >
                        {effort === "auto" ? "Auto" : effort.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <p className="current-setting">CURRENT DETENT <strong>{effortValue === "auto" ? "PROVIDER DEFAULT" : effortValue.toUpperCase()}</strong></p>
                </div>
              </div>

              {reasoningModes.length > 0 && (
                <div className="mode-row">
                  <div>
                    <span className="field-label">REASONING MODE</span>
                    <p className="control-description">Separate from effort; supported on compatible API surfaces.</p>
                  </div>
                  <div className="mode-switch" role="group" aria-label="Reasoning mode">
                    <button
                      type="button"
                      className={!configuration.reasoningMode ? "is-selected" : ""}
                      onClick={() => setReasoningMode(undefined)}
                      aria-pressed={!configuration.reasoningMode}
                    >Default</button>
                    {reasoningModes.map((mode) => (
                      <button
                        type="button"
                        key={mode}
                        className={configuration.reasoningMode === mode ? "is-selected" : ""}
                        onClick={() => setReasoningMode(mode)}
                        aria-pressed={configuration.reasoningMode === mode}
                      >{titleCase(mode)}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="output-control">
              <RotaryControl
                label="MAX OUTPUT"
                value={outputCeiling}
                min={128}
                max={outputControlLimit}
                step={outputControlLimit > model.maxOutputTokens ? 256 : 128}
                formatter={formatTokens}
                onChange={(value) => updateConfiguration({ maxOutputTokens: value })}
                helper={model.longDecodeMaxOutputTokens ? "Maximum response size · drag to adjust" : "Maximum response tokens · drag to adjust"}
              />
            </div>
          </div>

          <SamplingSupport modelId={model.id} />
          {model.longDecodeMaxOutputTokens && (
            <button
              type="button"
              className={`background-switch${configuration.backgroundExecution ? " is-enabled" : ""}`}
              aria-pressed={configuration.backgroundExecution}
              onClick={() => updateConfiguration({ backgroundExecution: !configuration.backgroundExecution })}
            >
              <span className="background-switch-led"><Zap size={12} /></span>
              <span className="background-copy"><strong>Background execution</strong><small>Required when the output ceiling exceeds {formatTokens(model.maxOutputTokens)} tokens.</small></span>
              <span className="background-state">{configuration.backgroundExecution ? "ENABLED" : "DISABLED"}</span>
            </button>
          )}

          <details className="toolchain-details">
            <summary className="toolchain-summary">
              <span>TOOLCHAIN / AUGMENTED CAPABILITY</span>
              <strong>{configuration.enabledTools.length} enabled / {model.tools.length} available</strong>
              <ChevronDown size={14} />
            </summary>
            <div className="toolchain-content">
              <div className="console-divider"><span>AVAILABLE TOOLS</span><i /></div>
          <div className="toolchain-header">
            <div>
              <h3>Available tools</h3>
              <p>Tools extend a model workflow; they are not a change to the base model itself.</p>
            </div>

          </div>
          {model.tools.length > 0 ? (
            <div className="tool-grid">
              {model.tools.map((toolId) => {
                const enabled = configuration.enabledTools.includes(toolId);
                return (
                  <button
                    type="button"
                    className={`tool-switch${enabled ? " is-enabled" : ""}`}
                    key={toolId}
                    aria-pressed={enabled}
                    onClick={() => onToolToggle(toolId)}
                  >
                    <span className="tool-switch-indicator">{enabled ? <Check size={11} /> : <span />}</span>
                    <span>{TOOL_LABELS[toolId] ?? titleCase(toolId)}</span>
                    <span className="tool-switch-state">{enabled ? "ON" : "OFF"}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="empty-inline">No tools are listed for this model in the current registry snapshot.</p>
          )}
          <p className="toolchain-note"><Info size={13} /> Some tools require a particular API surface. Compatibility is checked against the selected model and API before a request could be built.</p>
            </div>
          </details>
        </section>

        <aside className="readout-column">
          <section className={`surface-panel compatibility-panel${snapshot.compatibility.ok ? " is-compatible" : " is-incompatible"}`}>
            <div className="panel-topline">
              <div className="panel-index"><span className="panel-led" /> CONFIGURATION CHECK</div>
              <ShieldCheck size={16} />
            </div>
            <div className="compatibility-state">
              <span className="compatibility-icon">{snapshot.compatibility.ok ? <Check size={18} /> : <AlertTriangle size={18} />}</span>
              <div>
                <strong>{snapshot.compatibility.ok ? "Configuration valid" : "Review required"}</strong>
                <span>{snapshot.compatibility.ok ? "No known compatibility conflicts" : `${snapshot.compatibility.issues.length} issue${snapshot.compatibility.issues.length === 1 ? "" : "s"} detected`}</span>
              </div>
              <span className={`state-led ${snapshot.compatibility.ok ? "state-led-good" : "state-led-bad"}`} />
            </div>
            {!snapshot.compatibility.ok && (
              <ul className="issue-list">
                {snapshot.compatibility.issues.map((issue, index) => <li key={`${issue.field}-${index}`}><strong>{titleCase(issue.field)}:</strong> {issue.message}</li>)}
              </ul>
            )}
          </section>

          <section className="surface-panel economics-readout">
            <div className="panel-topline">
              <div className="panel-index"><span className="panel-led panel-led-amber" /> COST / SCENARIO ESTIMATE</div>
              <Zap size={15} />
            </div>
            <div className="cost-hero">
              <span className="field-label">ESTIMATED COST / REQUEST</span>
              <strong>{snapshot.requestCost ? formatUsd(snapshot.requestCost.totalCostUsd) : "—"}</strong>
              <span className="cost-subline">USD · standard tier · token + entered tool usage</span>
            </div>
            <div className="cost-secondary-grid">
              <div>
                <span>MONTHLY PROJECTION</span>
                <strong>{snapshot.monthlyProjection ? formatUsd(snapshot.monthlyProjection.projectedMonthlyCostUsd) : "—"}</strong>
              </div>
              <div>
                <span>REQUESTS / MONTH</span>
                <strong>{requestsPerMonth.toLocaleString("en-US")}</strong>
              </div>
            </div>
            <details className="cost-breakdown-details">
              <summary>Request breakdown <ChevronDown size={13} /></summary>
              <div className="cost-breakdown">
              <div className="breakdown-heading"><span>REQUEST BREAKDOWN</span><span>{snapshot.requestCost?.snapshotDate ?? "—"}</span></div>
              {snapshot.requestCost?.lineItems.length ? snapshot.requestCost.lineItems.map((item) => (
                <div className="breakdown-row" key={item.id}>
                  <span>{item.label}</span>
                  <strong>{formatUsd(item.costUsd)}</strong>
                </div>
              )) : <p className="empty-inline">Cost breakdown is unavailable for this model snapshot.</p>}
              </div>
            </details>
            <details className="pricing-details">
              <summary>Assumptions & exclusions <ChevronDown size={13} /></summary>
              <ul>
                {snapshot.requestCost?.notes.slice(0, 4).map((note, index) => <li key={index}>{note}</li>)}
                {snapshot.requestCost?.excludedComponents.map((item) => <li key={item.id}><strong>{item.label}:</strong> {item.reason}</li>)}
                <li>Usage values are editable estimates, not provider telemetry or an invoice.</li>
              </ul>
            </details>
          </section>
        </aside>
      </div>

      <section className="surface-panel workload-panel">
        <div className="workload-heading">
          <div>
            <div className="panel-index"><span className="panel-led panel-led-amber" /> REQUEST PROFILE / LOCAL ASSUMPTIONS</div>
            <h2>Set your usage.</h2>
            <p>Estimate how much you send the model and how often you use it. These assumptions change the cost estimate, not published benchmark results.</p>
          </div>
          <span className="estimate-badge">ESTIMATE ONLY</span>
        </div>
        <div className="workload-dials">
          <RotaryControl
            label="INPUT TOKENS"
            value={estimatedUsage.inputTokens}
            min={128}
            max={currentInputCeiling}
            step={128}
            formatter={formatTokens}
            onChange={(value) => setEstimatedUsage({ inputTokens: value })}
            helper="Approximate tokens sent per request"
            size="small"
          />
          <RotaryControl
            label="OUTPUT TOKENS"
            value={estimatedUsage.outputTokens}
            min={64}
            max={Math.max(64, outputControlLimit)}
            step={64}
            formatter={formatTokens}
            onChange={(value) => setEstimatedUsage({ outputTokens: value })}
            helper="Approximate response tokens per request"
            size="small"
          />
          <div className="volume-control">
            <div className="volume-title-row">
              <div>
                <span className="field-label">MONTHLY VOLUME</span>
                <p className="control-description">Estimated requests in a typical month.</p>
              </div>
              <strong>{requestsPerMonth.toLocaleString("en-US")}</strong>
            </div>
            <input
              aria-label="Requests per month"
              type="range"
              min={500}
              max={100_000}
              step={500}
              value={requestsPerMonth}
              onChange={(event) => setRequestsPerMonth(Number(event.target.value))}
            />
            <div className="range-endpoints"><span>500</span><span>100,000 requests</span></div>
            <div className="volume-summary"><span>PROJECTED MONTHLY SPEND</span><strong>{snapshot.monthlyProjection ? formatUsd(snapshot.monthlyProjection.projectedMonthlyCostUsd) : "—"}</strong></div>
          </div>
        </div>
        <div className={`workload-footnote${outputEstimateExceedsCeiling ? " workload-warning" : ""}`}><Info size={13} /> {outputEstimateExceedsCeiling ? `The average output estimate (${formatTokens(estimatedUsage.outputTokens)}) is above the configured output ceiling (${formatTokens(outputCeiling)}). Adjust one before treating this workload as feasible.` : "Cached input, cache writes, reasoning-token telemetry and metered tool usage are separate pricing dimensions. They remain at their current values unless explicitly entered elsewhere."}</div>
      </section>

      <section className="surface-panel mobile-evidence-panel" aria-label="Model evidence summary">
        <div className="mobile-panel-heading">
          <div>
            <span className="mobile-overline">PUBLISHED RESEARCH</span>
            <h2>What do we know?</h2>
            <p>Only results linked to this exact model version are shown.</p>
          </div>
          <span className="mobile-evidence-date">{formatDate(evidenceProfile?.researchSnapshot ?? modelRegistry.snapshotDate)}</span>
        </div>

        <div className="mobile-evidence-stats">
          <div><strong>{measuredDimensions}/{evidenceProfile?.dimensions.length ?? 0}</strong><span>Areas with direct evidence</span></div>
          <div><strong>{totalEvidence}</strong><span>Linked observations</span></div>
        </div>

        {totalEvidence === 0 ? (
          <div className="mobile-evidence-empty">
            <span className="mobile-evidence-empty-icon"><Info size={18} /></span>
            <div>
              <strong>No published results linked yet</strong>
              <p>We don&apos;t currently have benchmark observations connected to {model.displayName}. This does not mean the model performs poorly; it means we don&apos;t have verified results to show.</p>
            </div>
          </div>
        ) : (
          <div className="mobile-evidence-results">
            {evidenceProfile?.dimensions.filter((dimension) => dimension.evidence.length > 0).map((dimension) => (
              <details className="mobile-evidence-dimension" key={dimension.dimension}>
                <summary><span>{dimension.label}</span><strong>{dimension.evidence.length} result{dimension.evidence.length === 1 ? "" : "s"}</strong><ChevronDown size={14} /></summary>
                {dimension.evidence.map((item) => (
                  <div className="mobile-evidence-record" key={item.observationId}>
                    <strong>{item.benchmarkName}</strong>
                    <span>{item.score.toLocaleString("en-US", { maximumFractionDigits: 2 })} {item.scoreUnit.replaceAll("_", " ")} · {item.benchmarkVersionAsReported}</span>
                    <small>{item.publisher} · {formatDate(item.publishedAt)} · {item.modelNameAsReported} ({item.configurationAsReported})</small>
                    <a href={item.sourceUrl} target="_blank" rel="noreferrer">View source <ExternalLink size={11} /></a>
                  </div>
                ))}
              </details>
            ))}
            {contextualEvidence.map((item) => (
              <div className="mobile-evidence-record" key={item.observationId}>
                <strong>{item.benchmarkName}</strong>
                <span>{item.score.toLocaleString("en-US", { maximumFractionDigits: 2 })} {item.scoreUnit.replaceAll("_", " ")} · {item.benchmarkVersionAsReported}</span>
                <small>Composite result · {item.publisher} · {item.modelNameAsReported}</small>
                <a href={item.sourceUrl} target="_blank" rel="noreferrer">View source <ExternalLink size={11} /></a>
              </div>
            ))}
            {agentEvidence.length > 0 && (
              <details className="mobile-evidence-class">
                <summary>Model + tool / agent results ({agentEvidence.length}) <ChevronDown size={13} /></summary>
                {agentEvidence.map((item) => <EvidenceItem evidence={item} key={item.observationId} />)}
              </details>
            )}
            {supplementaryEvidence.length > 0 && (
              <details className="mobile-evidence-class">
                <summary>Supplementary results ({supplementaryEvidence.length}) <ChevronDown size={13} /></summary>
                {supplementaryEvidence.map((item) => <EvidenceItem evidence={item} key={item.observationId} />)}
              </details>
            )}
            {historicalEvidence.length > 0 && (
              <details className="mobile-evidence-class">
                <summary>Historical results ({historicalEvidence.length}) <ChevronDown size={13} /></summary>
                {historicalEvidence.map((item) => <EvidenceItem evidence={item} key={item.observationId} />)}
              </details>
            )}
          </div>
        )}

        <details className="mobile-evidence-dimensions">
          <summary>Browse all capability areas <ChevronDown size={14} /></summary>
          <div>
            {evidenceProfile?.dimensions.map((dimension) => (
              <div className="mobile-dimension-row" key={dimension.dimension}>
                <span>{dimension.label}</span>
                <strong className={dimension.status === "published_evidence_available" ? "has-evidence" : ""}>
                  {dimension.status === "published_evidence_available" ? `${dimension.evidence.length} linked` : "Not measured"}
                </strong>
              </div>
            ))}
          </div>
        </details>

        <div className="mobile-evidence-footnote">
          <ShieldCheck size={14} />
          <span>Scores are tied to their reported model version, benchmark, configuration and test conditions. We don&apos;t turn missing data into a score.</span>
        </div>

        <div className="mobile-configuration-evidence">
          <span className="field-label">DO SETTINGS CHANGE PERFORMANCE?</span>
          <strong>Not measured by Knobs yet</strong>
          <p>We need matched experiments before claiming that a configuration change improves a model&apos;s results.</p>
        </div>
      </section>

      <section className="surface-panel evidence-panel">
        <div className="evidence-heading">
          <div>
            <div className="panel-index"><span className="panel-led" /> CAPABILITY / EVIDENCE MONITOR</div>
            <h2>What is actually known?</h2>
            <p>Evidence is shown at the level the source supports. Missing measurements are not model weaknesses.</p>
          </div>
          <div className="evidence-heading-meta">
            <div className="evidence-metrics-inline">
              <div>
                <strong>{measuredDimensions} of {evidenceProfile?.dimensions.length ?? 0}</strong>
                <span>DIMENSIONS WITH DIRECT EVIDENCE</span>
              </div>
              <div>
                <strong>{totalEvidence}</strong>
                <span>LINKED OBSERVATIONS</span>
              </div>
            </div>
            <div className="evidence-snapshot">
              <span>RESEARCH SNAPSHOT</span>
              <strong>{evidenceProfile?.researchSnapshot ?? "—"}</strong>
            </div>
          </div>
        </div>

        <div className="evidence-context-note">
          <p>Published results remain tied to their exact model version, benchmark, configuration and evaluation target. No universal intelligence score is inferred.</p>
          <span><strong>Latency / reliability:</strong> Not measured. No matched response-time or reliability observations are linked to this model snapshot.</span>
        </div>

        <div className="evidence-dimension-grid">
          {evidenceProfile?.dimensions.map((dimension) => (
            <article className={`dimension-row${dimension.status === "published_evidence_available" ? " has-evidence" : ""}`} key={dimension.dimension}>
              <span className="dimension-led" />
              <div className="dimension-copy">
                <strong>{dimension.label}</strong>
                <details className="dimension-explanation">
                  <summary>Context</summary>
                  <p>{dimension.explanation}</p>
                </details>
              </div>
              <span className={`dimension-status${dimension.status === "published_evidence_available" ? " status-measured" : ""}`}>
                {dimension.status === "published_evidence_available" ? `${dimension.evidence.length} source${dimension.evidence.length === 1 ? "" : "s"}` : "Not measured"}
              </span>
              {dimension.evidence.length > 0 && (
                <details className="dimension-details">
                  <summary>Records <ChevronDown size={12} /></summary>
                  {dimension.evidence.map((item) => (
                    <div className="dimension-evidence" key={item.observationId}>
                      <strong>{item.benchmarkName}</strong>
                      <span>{item.score} {item.scoreUnit.replaceAll("_", " ")} · {item.benchmarkVersionAsReported}</span>
                      <a href={item.sourceUrl} target="_blank" rel="noreferrer">Source <ExternalLink size={11} /></a>
                    </div>
                  ))}
                </details>
              )}
            </article>
          ))}
        </div>

        <div className="evidence-lower-grid">
          <div className="contextual-block">
            <div className="subsection-heading">
              <div><span className="field-label">CONTEXTUAL / COMPOSITE RESULTS</span><p>Useful context, not individual capability scores.</p></div>
              <span>{contextualEvidence.length} RECORDS</span>
            </div>
            {contextualEvidence.length > 0 ? (
              <div className="evidence-record-grid">{contextualEvidence.slice(0, 3).map((item) => <EvidenceItem evidence={item} key={item.observationId} />)}</div>
            ) : (
              <div className="evidence-empty"><Info size={15} /><span>No contextual published observation is linked to this exact model ID. Similar-looking model versions are not substituted.</span></div>
            )}
          </div>
          <div className="measurement-note">
            <div className="measurement-note-icon"><SlidersHorizontal size={17} /></div>
            <span className="field-label">CONFIGURATION EFFECTS</span>
            <strong>Not measured yet</strong>
            <p>{evidenceProfile?.configurationEffects.explanation ?? "A controlled comparison is required before attributing a capability change to an inference setting."}</p>
            <div className="measurement-foot"><span className="tiny-led" /> MATCHED EXPERIMENT REQUIRED</div>
          </div>
        </div>

        {(agentEvidence.length > 0 || supplementaryEvidence.length > 0 || historicalEvidence.length > 0) && (
          <details className="other-evidence-details">
            <summary>Other evidence classes <ChevronDown size={13} /></summary>
            <div className="other-evidence-list">
              {agentEvidence.length > 0 && <p><strong>Agent-system observations ({agentEvidence.length}):</strong> these measure a model plus its tools or harness.</p>}
              {supplementaryEvidence.length > 0 && <p><strong>Supplementary observations ({supplementaryEvidence.length}):</strong> useful supporting context, not core dimension scores.</p>}
              {historicalEvidence.length > 0 && <p><strong>Historical-only observations ({historicalEvidence.length}):</strong> retained for context, not current ranking.</p>}
            </div>
          </details>
        )}
      </section>

      <div className="studio-bottom-note">
        <span><ShieldCheck size={14} /> EVIDENCE-AWARE BY DESIGN</span>
        <span>Current pricing snapshot: {snapshot.requestCost?.snapshotDate ?? "unavailable"} · Cost values are estimates, not quotes.</span>
      </div>

      <details className="mobile-cost-dock">
        <summary className="mobile-cost-summary">
          <span className="mobile-cost-kicker">
            <span>COST ESTIMATE</span>
            <span className={`mobile-cost-status${snapshot.compatibility.ok ? " is-valid" : " is-warning"}`}>{snapshot.compatibility.ok ? "CONFIGURATION VALID" : "REVIEW CONFIGURATION"}</span>
          </span>
          <span className="mobile-cost-values">
            <span className="mobile-cost-value">
              <small>Per request</small>
              <strong>{snapshot.requestCost ? formatUsd(snapshot.requestCost.totalCostUsd) : "—"}</strong>
            </span>
            <span className="mobile-cost-value">
              <small>Per month</small>
              <strong>{snapshot.monthlyProjection ? formatUsd(snapshot.monthlyProjection.projectedMonthlyCostUsd) : "—"}</strong>
            </span>
            <ChevronDown className="mobile-cost-chevron" size={17} />
          </span>
          <span className="mobile-cost-hint">Estimate only · Updates as you adjust</span>
        </summary>
        <div className="mobile-cost-sheet">
          <div className="mobile-cost-sheet-heading">
            <strong>How this estimate adds up</strong>
            <span>Pricing snapshot · {snapshot.requestCost?.snapshotDate ?? "unavailable"}</span>
          </div>
          {snapshot.requestCost?.lineItems.length ? snapshot.requestCost.lineItems.map((item) => (
            <div className="mobile-cost-line" key={item.id}>
              <span>{item.label}</span>
              <strong>{formatUsd(item.costUsd)}</strong>
            </div>
          )) : <p className="empty-inline">A request breakdown is unavailable for this model snapshot.</p>}
          <div className="mobile-cost-total">
            <span>Estimated request total</span>
            <strong>{snapshot.requestCost ? formatUsd(snapshot.requestCost.totalCostUsd) : "—"}</strong>
          </div>
          <p className="mobile-cost-disclaimer">This is a modelled estimate using your entered usage and the selected pricing snapshot. It is not a provider quote or invoice.</p>
          <details className="mobile-cost-exclusions">
            <summary>Assumptions and exclusions <ChevronDown size={13} /></summary>
            <ul>
              {snapshot.requestCost?.notes.slice(0, 4).map((note, index) => <li key={index}>{note}</li>)}
              {snapshot.requestCost?.excludedComponents.map((item) => <li key={item.id}><strong>{item.label}:</strong> {item.reason}</li>)}
            </ul>
          </details>
        </div>
      </details>
    </main>
  );
}
