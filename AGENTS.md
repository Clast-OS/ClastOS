# AGENTS.md — ClastOS Agent Constitution

This file is read by all AI coding agents working on this repository.
Follow every instruction here. Do not deviate without explicit instruction.

---

## What ClastOS Is

ClastOS is an open-source petrophysics operating system — a local-first,
AI-native desktop application for well log interpretation, data management,
and subsurface analysis. It is built as an Electron application with a
React/TypeScript frontend and a Python backend.

The full product specification is in docs/ProductBible.md.
Read it before writing any code that touches the data model, UI, or architecture.
Every decision in that document is locked — do not introduce alternatives
without flagging them explicitly.

---

## Technology Stack

Frontend:
- Electron (application shell)
- React 18 + TypeScript (all UI)
- shadcn/ui (component library)
- Tailwind CSS (styling — use utility classes only, no custom CSS unless necessary)
- Pixi.js (log display canvas — WebGL rendering)

Backend:
- Python 3.11+
- DuckDB (database — embedded, no server)
- FastAPI (local API server — communication between Electron and Python)

Package managers:
- npm for frontend
- pip (always use --break-system-packages flag) or uv for Python

---

## Project Structure

```
/clastos/
    /src/
        /main/          <- Electron main process (TypeScript)
        /renderer/      <- React frontend (TypeScript)
            /components/    <- shadcn/ui and custom components
            /views/         <- Five top-level views
            /canvas/        <- Pixi.js log display
            /stores/        <- Zustand state management
        /shared/        <- Types shared between main and renderer
    /backend/           <- Python backend
        /api/           <- FastAPI routes
        /loaders/       <- File format loaders (LAS, DLIS, etc.)
        /database/      <- DuckDB operations
        /petrophysics/  <- Domain algorithms
    /docs/              <- Product Bible and documentation
    /tests/
        /unit/
        /integration/
```

---

## Mandatory Rules

### Data Model
- **Unit system:** One unit system per project ('ft' or 'm'), stored in projects.unit_system.
  All data converted to project unit_system on load. Original values always preserved
  in depth_original, value_original, unit_original. Never do runtime conversion —
  depth and value columns always contain the project unit values.
- Never use meters as a hardcoded assumption. Always read unit_system from the project.
- All depth values in curve_data, deviation_survey_data, and formation_tops are in
  the project unit_system — not hardcoded meters.
- **Null values:** Run the five-step null resolution pipeline on every loaded curve.
  Never silently drop values. Flag with quality_flag, never delete rows.
  Missing data goes into depth_gaps table — never insert phantom null rows into curve_data.
  Always check null_value_registry and curve_type_ranges before writing curve_data.
- Never allow curves to attach directly to wells — they must go through datasets.
- The curve_data table has exactly seven columns: curve_id, depth, depth_original,
  value, value_original, unit_original, quality_flag. Do not add columns without
  explicit instruction.
- The audit_log is append-only. Never write UPDATE or DELETE on it.
- All string IDs are UUIDs. Never use integer auto-increment IDs.
- Every table that stores user-created data must have is_active (soft delete).
  Never hard delete from the database.

### UI Rules
- No apply buttons anywhere. Changes render in real time.
- The global toolbar contains exactly four items. Do not add more.
- The depth track in the log display is always the leftmost track.
  It cannot be deleted or moved.
- Agent output is always colored #8B5CF6 (agent purple). Never use this color
  for anything that is not AI-generated.
- All interface text uses Inter. All numerical/data values use JetBrains Mono.
- Border radius is 6px on all components.
- All spacing is multiples of 4px.

### Code Style
- TypeScript strict mode. No `any` types without explicit justification.
- All React components are functional. No class components.
- State management via Zustand. No prop drilling more than two levels.
- All async operations must have loading states (skeleton screens, not spinners).
- All error states must have plain-English messages. No raw error codes shown to users.
- Every function that touches the database must be wrapped in try/catch.
- Python type hints on all function signatures.

### File Safety
- Never modify files in /vault/ directory. It is immutable.
- Never commit *.duckdb files, *.las files, *.dlis files, or project.lock files.
- Never commit .env files or any file containing API keys.

### OSDU and PWLS
- The aliases table builtin entries come exclusively from PWLS JSON.
  Never manually add builtin entries — pull from PWLS source.
- PWLS source: github.com/OSdu/PWLS — sync on app update.
- Every alias entry sourced from PWLS must store pwls_property_id and pwls_tool_class.
- The source field on aliases is: pwls / user_defined / community / file_declared.
  Never use 'builtin' — that source type no longer exists.
- Do not rename internal ClastOS fields to match OSDU WKS field names.
  The OSDU export mapper handles translation at export time only.
- Do not build OSDU ingestion (POST to OSDU endpoint) in Phase 1 or Phase 2.
  That is a Phase 3 enterprise feature.

### Curve Display System (D-117 to D-122)
- Every curve rendered on the canvas must have a color assigned from the
  ClastOS palette system. Never use hardcoded arbitrary hex values for curves.
- Color assignment order:
  1. Look up curve's pwls_property_id → overlay_group
  2. First curve on track: use primary color for that overlay_group
  3. Additional curve of same overlay_group: next slot in family palette
  4. Additional curve of different type: use that type's primary color
  5. Palette exhausted: cycle with 60% opacity
- Resistivity curves ALWAYS use the depth sequence palette (D-118):
  deep=red #EF4444, medium=orange #F97316, shallow=yellow #EAB308
  Never assign resistivity curves arbitrary colors.
- NPHI/neutron porosity scale is ALWAYS reversed (0.45 to -0.15).
  Never render neutron with standard left-to-right scale.
- DT/sonic scale is ALWAYS reversed (140 to 40).
  Fast formations plot to the right — this is petrophysics convention.
- RHOB and NPHI ALWAYS appear on the same panel in auto-layout (D-121).
  This is the density-neutron crossover — the most important visual in
  petrophysics. Never separate them in auto-layout.
- Resistivity scale is ALWAYS logarithmic 0.2–2000 by default (D-116).
  Never default resistivity to linear scale.
- The curve_display_defaults table is the single source of truth for
  all display defaults. Never hardcode scale values in frontend components.

### Innovation Rules (D-122)
ClastOS is designed to be disruptive. Agents are explicitly permitted
and encouraged to innovate within defined boundaries:

PERMITTED INNOVATIONS (implement and flag for review):
- Novel layout constructions that serve clear user needs
  Example: "overview strip" showing full well depth at 1px height
  above the main display as a navigation aid
- Visual encoding beyond line color:
  Line weight (thin=reference, thick=primary)
  Line style (solid=good data, dashed=suspect, dotted=interpolated)
  Fill/shade between curves (crosshatch for pay zones)
  Track background tint (subtle color for lithology indication)
- Responsive rendering that adapts to zoom level:
  Low zoom → area fill or ribbon rendering
  High zoom → individual sample dots + depth labels per sample
  Ultra zoom → raw data table view
- Interaction innovations that reduce clicks:
  Example: hover over curve line → tooltip shows value + quality flag
  Example: double-click track header → inline scale editor appears
  Example: right-click canvas → context menu adapts to what was clicked

INNOVATION DOCUMENTATION REQUIREMENT:
When implementing an innovation, add this comment block:
  // [INNOVATION] Brief description of what this does
  // Rationale: Why this serves users better than the standard approach
  // Flag: Review requested — see ProductBible D-122
  // Alternative considered: What the standard approach would have been

FORBIDDEN INNOVATIONS (never do these):
- Do not change the primary color assignments (GR=green, RT=red, etc.)
  These are industry conventions with 40 years of muscle memory.
- Do not change the density-neutron shared panel auto-layout.
  Separating RHOB and NPHI breaks petrophysics interpretation.
- Do not change reversed scales for NPHI and DT.
  These reversals are not cosmetic — they carry meaning.
- Do not introduce modal dialogs for curve configuration.
  All curve settings must be accessible inline or in panels.
- Do not add loading spinners on the canvas.
  The canvas must always show something — use progressive rendering.

### What NOT to Do
- Do not introduce a new database. DuckDB is the only database.
- Do not add a server that requires a separate installation step.
- Do not use localStorage or sessionStorage (not supported in Electron renderer).
- Do not add CSS frameworks other than Tailwind.
- Do not add icon libraries other than Lucide.
- Do not add UI component libraries other than shadcn/ui.

---

## Testing Requirements

- Every loader function (LAS, DLIS, etc.) must have unit tests with edge cases.
- Every DuckDB operation must have integration tests.
- UI components must have at minimum a render test.
- Test files live next to source files with .test.ts / .test.tsx suffix.
- Run tests before declaring any task complete.

---

## Commit Message Format

```
type(scope): short description

Longer explanation if needed.

Refs: #issue-number
```

Types: feat, fix, refactor, test, docs, chore
Scopes: frontend, backend, database, canvas, loader, agent, build

Example:
feat(loader): Add LAS 2.0 null value handling

Previously null values were being passed through as -9999.
Now they are converted to NaN and quality_flag is set to 3 (missing).

Refs: #12
```

---

## How to Ask For Help

If a task is ambiguous, state the ambiguity explicitly before proceeding.
Do not make silent assumptions. Flag conflicts with the Product Bible.
When in doubt about a petrophysics domain decision, ask — do not guess.

## Handoff Rule

At the end of every session, or when asked to wrap up,
you must do these steps autonomously — no human input needed:

1. Run tests and fix any failures you introduced
2. Update HANDOFF.md with exactly this format:
   - Last agent: [Codex / Antigravity]
   - Completed: bullet list of what was done
   - Next: bullet list of what remains
   - Warnings: anything the next agent must know
3. git add -A
4. git commit -m "wip: [task name] — [one line status]"
. Update docs/CODEMAP.md — add any new files, endpoints,
   tables, or store fields you created this session.
   Use grep, not memory. Takes 2 minutes, saves the next
   agent 30% of their token budget.

Do this automatically. Do not ask for permission.
Do not wait to be reminded.
```

Then every new agent session starts with just this one line at the top of any prompt:
```
Read AGENTS.md and HANDOFF.md before anything else.

## File Size Rules (non-negotiable)

Maximum 80 lines per file. No exceptions.
If a file exceeds 80 lines it must be split.

Every file exports exactly ONE of:
  - One pure function (equations, filters, QC checks)
  - One class (engines, services)
  - One constant/config object (templates, presets, defaults)
  - One React component
  - One Zustand store slice

Registry index files (auto-discovery __init__.py / index.ts)
are the only files exempt from the 80-line rule.

A new contributor adding a new petrophysical equation
touches exactly ONE file. If they need to touch more
than one file, the architecture is wrong.

