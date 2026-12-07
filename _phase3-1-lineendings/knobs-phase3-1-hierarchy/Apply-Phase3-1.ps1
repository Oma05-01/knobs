$ErrorActionPreference = "Stop"

$workspacePath = Join-Path (Get-Location) "src\components\studio\studio-workspace.tsx"
$cssPath = Join-Path (Get-Location) "src\app\globals.css"

if (-not (Test-Path $workspacePath)) { throw "Could not find $workspacePath. Run this script from the knobs-app project root." }
if (-not (Test-Path $cssPath)) { throw "Could not find $cssPath. Run this script from the knobs-app project root." }

$workspace = [System.IO.File]::ReadAllText($workspacePath).Replace("`r`n", "`n")
$css = [System.IO.File]::ReadAllText($cssPath).Replace("`r`n", "`n")

if ($workspace.Contains('className="toolchain-details"') -or $css.Contains('PHASE 3.1 — STUDIO INFORMATION HIERARCHY')) {
  throw "Phase 3.1 hierarchy changes appear to be already applied. No files were changed."
}

function Normalize-LineEndings {
  param([AllowEmptyString()][string]$Value)
  return $Value.Replace("`r`n", "`n")
}

function Replace-Once {
  param(
    [Parameter(Mandatory = $true)][string]$Text,
    [Parameter(Mandatory = $true)][string]$Old,
    [Parameter(Mandatory = $true)][AllowEmptyString()][string]$New,
    [Parameter(Mandatory = $true)][string]$Description
  )

  $index = $Text.IndexOf($Old, [System.StringComparison]::Ordinal)
  if ($index -lt 0) { throw "Could not locate the expected source block: $Description. No files were changed." }
  $nextIndex = $Text.IndexOf($Old, $index + $Old.Length, [System.StringComparison]::Ordinal)
  if ($nextIndex -ge 0) { throw "Found more than one matching source block for: $Description. No files were changed." }

  return $Text.Substring(0, $index) + $New + $Text.Substring($index + $Old.Length)
}

# Remove the obsolete icon import because the integrity card is being folded into the evidence header.
$workspace = Replace-Once $workspace "  CircleHelp,`n" "" "CircleHelp import"
if ($workspace -notmatch 'CircleHelp') {
  # The import is expected to be fully removed. This branch intentionally does nothing.
}

# Rename the card so the interface never implies that a local estimate is live provider telemetry.
$workspace = Replace-Once $workspace "COST / LIVE ESTIMATE" "COST / SCENARIO ESTIMATE" "cost panel label"

# Turn the toolchain into a progressive-disclosure section, collapsed by default.
$oldToolDivider = '          <div className="console-divider"><span>TOOLCHAIN / AUGMENTED CAPABILITY</span><i /></div>'
$newToolDivider = @'
          <details className="toolchain-details">
            <summary className="toolchain-summary">
              <span>TOOLCHAIN / AUGMENTED CAPABILITY</span>
              <strong>{configuration.enabledTools.length} enabled / {model.tools.length} available</strong>
              <ChevronDown size={14} />
            </summary>
            <div className="toolchain-content">
              <div className="console-divider"><span>AVAILABLE TOOLS</span><i /></div>
'@
$workspace = Replace-Once $workspace $oldToolDivider $newToolDivider "toolchain section opening"

$oldToolCount = '            <span className="tool-count">{configuration.enabledTools.length} ENABLED <b>/</b> {model.tools.length} AVAILABLE</span>'
$workspace = Replace-Once $workspace $oldToolCount "" "duplicate tool count"

$oldToolEnd = '          <p className="toolchain-note"><Info size={13} /> Some tools require a particular API surface. Compatibility is checked against the selected model and API before a request could be built.</p>' + "`n" + '        </section>'
$newToolEnd = '          <p className="toolchain-note"><Info size={13} /> Some tools require a particular API surface. Compatibility is checked against the selected model and API before a request could be built.</p>' + "`n" + '            </div>' + "`n" + '          </details>' + "`n" + '        </section>'
$workspace = Replace-Once $workspace $oldToolEnd $newToolEnd "toolchain section closing"

# Put the detailed line items behind a disclosure; headline costs remain visible.
$workspace = Replace-Once $workspace '            <div className="cost-breakdown">' ('            <details className="cost-breakdown-details">' + "`n" + '              <summary>Request breakdown <ChevronDown size={13} /></summary>' + "`n" + '              <div className="cost-breakdown">') "cost breakdown opening"
$workspace = Replace-Once $workspace ('            </div>' + "`n" + '            <details className="pricing-details">') ('              </div>' + "`n" + '            </details>' + "`n" + '            <details className="pricing-details">') "cost breakdown closing"

# Remove the separate integrity card; put its useful counts next to the evidence snapshot.
$integrityPattern = '(?s)\r?\n\s*<section className="surface-panel model-integrity-panel">.*?</section>'
$integrityMatches = [regex]::Matches($workspace, $integrityPattern)
if ($integrityMatches.Count -ne 1) { throw "Could not uniquely locate the Model Integrity card. No files were changed." }
$workspace = [regex]::Replace($workspace, $integrityPattern, "", 1)

$oldEvidenceSnapshot = @'
          <div className="evidence-snapshot">
            <span>RESEARCH SNAPSHOT</span>
            <strong>{evidenceProfile?.researchSnapshot ?? "—"}</strong>
          </div>
'@
$oldEvidenceSnapshot = Normalize-LineEndings $oldEvidenceSnapshot
$newEvidenceSnapshot = @'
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
'@
$newEvidenceSnapshot = Normalize-LineEndings $newEvidenceSnapshot
$workspace = Replace-Once $workspace $oldEvidenceSnapshot $newEvidenceSnapshot "evidence summary metrics"

$oldEvidenceHeadingEnd = @'
        </div>

        <div className="evidence-dimension-grid">
'@
$oldEvidenceHeadingEnd = Normalize-LineEndings $oldEvidenceHeadingEnd
$newEvidenceHeadingEnd = @'
        </div>

        <div className="evidence-context-note">
          <p>Published results remain tied to their exact model version, benchmark, configuration and evaluation target. No universal intelligence score is inferred.</p>
          <span><strong>Latency / reliability:</strong> Not measured. No matched response-time or reliability observations are linked to this model snapshot.</span>
        </div>

        <div className="evidence-dimension-grid">
'@
$newEvidenceHeadingEnd = Normalize-LineEndings $newEvidenceHeadingEnd
# Replace only the instance after evidence-heading; earlier sections may have the same closing pattern.
$evidenceHeadingIndex = $workspace.IndexOf('<div className="evidence-heading">', [System.StringComparison]::Ordinal)
if ($evidenceHeadingIndex -lt 0) { throw "Could not find evidence heading. No files were changed." }
$beforeEvidence = $workspace.Substring(0, $evidenceHeadingIndex)
$afterEvidence = $workspace.Substring($evidenceHeadingIndex)
$afterEvidence = Replace-Once $afterEvidence $oldEvidenceHeadingEnd $newEvidenceHeadingEnd "evidence context note"
$workspace = $beforeEvidence + $afterEvidence

# Keep dimension explanations available, but don't let ten repeated paragraphs dominate the page.
$workspace = Replace-Once $workspace '                <span>{dimension.explanation}</span>' @'
                <details className="dimension-explanation">
                  <summary>Context</summary>
                  <p>{dimension.explanation}</p>
                </details>
'@ "expandable evidence explanations"

# Append a focused hierarchy layer without disturbing the existing design tokens or component styles.
$cssAppend = @'

/* ================================================================
   PHASE 3.1 — STUDIO INFORMATION HIERARCHY
   Keep primary controls prominent; progressively disclose detail.
   ================================================================ */
.studio-page {
  width: min(1360px, calc(100% - 64px));
  padding-top: 38px;
}

.studio-heading {
  margin-bottom: 23px;
  gap: 24px;
}

.studio-heading h1 {
  margin: 14px 0 9px;
  font-size: clamp(32px, 3.5vw, 45px);
}

.studio-lede {
  max-width: 500px;
  font-size: 12px;
  line-height: 1.6;
}

.studio-layout {
  grid-template-columns: minmax(0, 1.7fr) minmax(290px, .78fr);
  gap: 14px;
}

.console-panel {
  padding: 20px 21px 18px;
}

.readout-column {
  gap: 11px;
}

.compatibility-panel,
.economics-readout {
  padding: 16px;
}

.compatibility-state {
  padding: 15px 0 1px;
}

.cost-hero {
  margin-top: 17px;
  padding-bottom: 13px;
}

.cost-hero > strong {
  font-size: 30px;
}

.cost-secondary-grid {
  padding: 12px 0;
}

.cost-breakdown-details,
.toolchain-details {
  border-top: 1px solid rgba(185, 203, 196, .1);
  margin-top: 11px;
  padding-top: 11px;
}

.cost-breakdown-details > summary,
.toolchain-summary,
.dimension-explanation > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  color: #87948d;
  cursor: pointer;
  list-style: none;
  font: 9px var(--font-mono);
  letter-spacing: .08em;
}

.cost-breakdown-details > summary::-webkit-details-marker,
.toolchain-summary::-webkit-details-marker,
.dimension-explanation > summary::-webkit-details-marker {
  display: none;
}

.cost-breakdown-details[open] > summary svg,
.toolchain-details[open] > .toolchain-summary svg,
.dimension-explanation[open] > summary svg {
  transform: rotate(180deg);
}

.cost-breakdown-details > summary svg,
.toolchain-summary svg {
  flex: 0 0 auto;
  color: #a58b62;
  transition: transform .18s ease;
}

.cost-breakdown-details .cost-breakdown {
  padding-top: 11px;
}

.toolchain-details {
  margin-top: 20px;
  padding-top: 13px;
}

.toolchain-summary strong {
  margin-left: auto;
  color: #a9b49f;
  font: 8px var(--font-mono);
  letter-spacing: .06em;
  text-transform: uppercase;
}

.toolchain-summary > span:first-child {
  color: #aab5ac;
}

.toolchain-content {
  padding-top: 12px;
}

.toolchain-content > .console-divider {
  margin-top: 7px;
}

.toolchain-content .toolchain-header {
  margin-top: 0;
}

.toolchain-content .toolchain-header p {
  max-width: 520px;
}

.evidence-heading {
  align-items: flex-start;
}

.evidence-heading-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  flex: 0 0 auto;
}

.evidence-metrics-inline {
  display: flex;
  align-items: stretch;
  gap: 18px;
}

.evidence-metrics-inline > div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.evidence-metrics-inline > div + div {
  padding-left: 17px;
  border-left: 1px solid rgba(185, 203, 196, .1);
}

.evidence-metrics-inline strong {
  color: #d4ddd3;
  font: 13px var(--font-mono);
}

.evidence-metrics-inline span {
  color: #65736b;
  font: 7px var(--font-mono);
  letter-spacing: .1em;
}

.evidence-context-note {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 20px;
  margin-top: 15px;
  padding: 11px 13px;
  border: 1px solid rgba(185, 203, 196, .08);
  border-radius: 7px;
  background: rgba(0, 0, 0, .12);
}

.evidence-context-note p,
.evidence-context-note > span {
  margin: 0;
  color: #748178;
  font-size: 8px;
  line-height: 1.55;
}

.evidence-context-note p {
  max-width: 560px;
}

.evidence-context-note > span {
  max-width: 330px;
  text-align: right;
}

.evidence-context-note strong {
  color: #a9b49f;
  font-weight: 600;
}

.dimension-copy {
  gap: 4px;
}

.dimension-explanation {
  min-width: 0;
}

.dimension-explanation > summary {
  justify-content: flex-start;
  width: fit-content;
  color: #78867e;
  font-size: 7px;
  letter-spacing: .06em;
}

.dimension-explanation > p {
  margin: 7px 0 0;
  color: #758279;
  font-size: 8px;
  line-height: 1.55;
}

.evidence-dimension-grid {
  margin-top: 17px;
}

.evidence-lower-grid {
  margin-top: 17px;
}

@media (max-width: 1100px) {
  .studio-page {
    width: min(100% - 48px, 1040px);
  }

  .studio-layout {
    grid-template-columns: minmax(0, 1.45fr) minmax(270px, .85fr);
  }

  .evidence-context-note {
    flex-direction: column;
    gap: 6px;
  }

  .evidence-context-note > span {
    max-width: none;
    text-align: left;
  }
}

@media (max-width: 860px) {
  .studio-page {
    width: min(100% - 36px, 720px);
  }

  .evidence-heading-meta {
    align-items: flex-start;
  }
}

@media (max-width: 600px) {
  .studio-page {
    width: calc(100% - 28px);
    padding-top: 31px;
  }

  .evidence-heading-meta {
    width: 100%;
    gap: 10px;
  }

  .evidence-metrics-inline {
    width: 100%;
    justify-content: flex-start;
  }

  .evidence-context-note {
    padding: 10px;
  }

  .toolchain-summary {
    flex-wrap: wrap;
  }

  .toolchain-summary strong {
    margin-left: 0;
  }
}
'@
$cssAppend = Normalize-LineEndings $cssAppend

$css = $css.TrimEnd() + $cssAppend + "`n"

# Make timestamped backups before writing either file.
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
Copy-Item $workspacePath "$workspacePath.$timestamp.phase3-1.bak"
Copy-Item $cssPath "$cssPath.$timestamp.phase3-1.bak"

[System.IO.File]::WriteAllText($workspacePath, $workspace, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($cssPath, $css, [System.Text.UTF8Encoding]::new($false))

Write-Host "Phase 3.1 hierarchy update applied." -ForegroundColor Green
Write-Host "Backups created with suffix .$timestamp.phase3-1.bak"
Write-Host "Toolchain and cost line items are now progressively disclosed; evidence details are expandable."
