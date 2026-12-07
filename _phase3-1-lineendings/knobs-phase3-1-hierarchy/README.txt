KNOBS — PHASE 3.1: STUDIO INFORMATION HIERARCHY (LINE-ENDINGS FIX)

Purpose
-------
This patch reduces first-screen density without changing pricing calculations,
model compatibility rules, workload state, or benchmark data.

Changes
-------
1. Collapses the Toolchain by default while keeping enabled/available counts visible.
2. Collapses detailed request cost line items; headline costs remain visible.
3. Moves model integrity counts into the Evidence heading.
4. Keeps latency/reliability caveats visible in a compact evidence note.
5. Makes capability explanations expandable.
6. Renames COST / LIVE ESTIMATE to COST / SCENARIO ESTIMATE.
7. Adds tighter spacing and responsive hierarchy refinements.

Important
---------
The previous script compared LF-normalized source text against PowerShell
here-strings that retained CRLF line endings. This version normalizes both
sides before matching. The prior attempts stopped before the write section,
so they did not modify the source files.

The script checks every expected source block first. Only after all checks pass
does it create timestamped backups and write the two updated files.

Install
-------
1. Extract this ZIP into the project root.
2. Run PowerShell from C:\Users\user\knobs-app.
3. Run: powershell -ExecutionPolicy Bypass -File .\Apply-Phase3-1.ps1
4. Run npm run lint, npm run test, and npm run build.
