KNOBS — PHASE 3.1: STUDIO INFORMATION HIERARCHY

Purpose
-------
This patch reduces first-screen density without changing pricing calculations,
model compatibility rules, workload state, or benchmark data.

Changes
-------
1. Collapses the Toolchain by default while keeping enabled/available counts visible.
2. Collapses the detailed request cost line items; headline cost and monthly estimate remain visible.
3. Moves model integrity counts into the Evidence heading rather than keeping a separate readout card.
4. Keeps latency/reliability caveats visible as a compact evidence note.
5. Makes each capability explanation expandable instead of showing ten long paragraphs at once.
6. Changes "COST / LIVE ESTIMATE" to "COST / SCENARIO ESTIMATE" to avoid suggesting live provider telemetry.
7. Adds tighter spacing and responsive hierarchy refinements.

Safety
------
The PowerShell script checks expected source blocks before writing and creates
.timestamp.phase3-1.bak backups of both files. It refuses to run if the patch
appears already applied. It must be run from the knobs-app project root.

Install
-------
1. Extract this ZIP into your project folder.
2. Open PowerShell in C:\Users\user\knobs-app.
3. Run: powershell -ExecutionPolicy Bypass -File .\Apply-Phase3-1.ps1
4. Run npm run lint, npm run test, and npm run build.

The patch script explicitly permits an empty replacement string for safe removal
of the obsolete icon import. The previous archive omitted that PowerShell
parameter attribute; use this corrected archive instead.

If the script reports that an expected source block cannot be found, stop and
send the error rather than manually forcing a partial replacement.
