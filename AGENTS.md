# AGENTS.md — ClastOS Agent Constitution

This file is read by all AI coding agents working on this repository.
Follow every instruction here. If this file conflicts with the live codebase,
prefer the live codebase and update this file as part of the task.

Conflict precedence:
- Product Bible wins for product behavior, domain interpretation, data model,
  and petrophysics invariants.
- Live code wins for current placement, imports, tooling, and local patterns.
- If both disagree in a way that changes behavior, flag it before editing.

---

## What ClastOS Is

ClastOS is an open-source petrophysics operating system: a local-first,
AI-native desktop application for well log interpretation, data management,
and subsurface analysis. It is built as an Electron app with a React and
TypeScript renderer plus a Python backend.

Full product specification: `docs/ProductBible.md`

Product and domain constraints from the Product Bible are still authoritative.
Do not invent alternative product behavior silently. If the current codebase
and the Product Bible disagree, flag it explicitly.

---

## How to Start Every Session

Do these steps in order. Do not skip them.

1. Read this file completely.
2. Read `START-HERE.md` — it maps the backend and renderer directories and
   points at the right index for the task.
3. Read `docs/CODEMAP.md` if the task touches architecture, routing, stores,
   workflows, or backend domains.
4. Read the relevant Product Bible sections before changing data model, UI
   behavior, workflows, or interpretation logic.
5. Inspect the nearby code and tests before editing.
6. Only then write code.

Prefer a generated index over grepping when one covers the task:
`docs/codemap/api-routes.md` (endpoints), `docs/TOOLS.md` (agent tools),
`docs/TESTS.md` (tests). Never hand-edit those three files.

## Repository Exploration Rules

Do not use `find`, `ls`, or `cat` to explore the codebase.

Use:
- `rg --files` for file discovery
- `rg` for text search
- `sed -n` or `nl -ba | sed -n` for file reads

When documentation and the code disagree, trust the code first and then fix
the documentation.

Run `git status --short` before editing and again before final handoff. If
another change overlaps files you need to edit, inspect it and work with it.
Ask only if the overlap makes the task ambiguous or unsafe.

---

## Technology Stack

Frontend:
- Electron
- React 19 + TypeScript
- Zustand 5
- Tailwind CSS
- Pixi.js
- `@xyflow/react`
- FlexLayout
- Lucide React

Backend:
- Python 3.11+
- FastAPI
- DuckDB
- numpy / scipy / sklearn

Package managers:
- `npm` for frontend
- `uv` or `pip --break-system-packages` for Python

### Zustand Rules (MANDATORY)

1. Always use selectors when consuming stores. Never call `useXxxStore()`
   without a selector argument.

2. Prefer `useShallow(...)` when selecting multiple values from the same store.

3. Never define React components inside other components. Define them at module
   scope or in their own files.

4. Feature state may live in feature-local stores or shared store slices.
   Follow the existing pattern in the area you are touching instead of forcing
   a move.

---

## Current Architecture (authoritative)

This repository is a hybrid of feature-domain frontend code and domain-based
backend code. Treat this section as authoritative for new work.

Frontend:
- `src/main/` contains Electron main-process code.
- `src/renderer/features/` contains feature domains such as `app`, `agent`,
  `canvas`, `canvas-1.0`, `canvas-engine`, `crossplot`, `data-coverage`,
  `histogram`, `import-wizard`, `inventory-intent`, `loading`,
  `project-browser`, `user-nodes`, `wellCanvas`, and `workflow`.
- `src/renderer/shared/` contains shared stores, events, and common types.
- `src/renderer/stores/` contains cross-feature stores and store slices.
- `src/renderer/components/` and `src/renderer/views/` still exist and are
  part of the live app. Do not force migrations unless the task requires it.
- `DesignerUX/` is a separate Vite/React design sandbox. Treat it as prototype
  and UX exploration code unless a task explicitly says to promote changes into
  the production Electron app.

Backend:
- `backend/api/` contains FastAPI entrypoints plus route subpackages.
- `backend/services/` contains business logic and database-backed operations.
- `backend/workflow/` is a first-class subsystem for workflow contracts,
  manifests, validation, execution, and runtime behavior.
- `backend/agent/` is a first-class subsystem for chat, approvals, providers,
  tool runtime, and thread state.
- `backend/ontology/` is a first-class subsystem for the project-scoped
  object/link/search facade, the nested inventory view, and project
  resolution. Other subsystems consume its public facade, not raw SQL.
- `backend/services/intents/` owns the inventory-intent contract plus
  project `<project>/Intents/*.intent.json` documents (project-over-seed).
- `backend/database/` contains schema, connection helpers, tables, and project
  entity helpers.
- `backend/petrophysics/` contains pure or mostly pure interpretation logic,
  equations, templates, and trendline logic.
- `backend/loaders/` contains import and parsing logic.
- `backend/vault/` contains file-vault behavior.

### Architecture Rules

1. Prefer these boundaries for new code:
   - `backend/petrophysics/`: pure scientific computation, no FastAPI, no
     project IO.
   - `backend/services/`: business logic and project/database orchestration.
   - `backend/api/`: request validation, response mapping, and thin route glue.

2. `backend/workflow/` and `backend/agent/` are allowed to have their own
   internal architecture. Do not force them into the petrophysics/services/api
   model when that hurts clarity.

3. Thin routes are preferred, but legacy route modules exist. When touching
   a legacy file, improve the local design if practical. Do not perform broad
   drive-by refactors unless the task is specifically architectural cleanup.

4. New modules should be placed where neighboring code already lives. Do not
   relocate working code only to satisfy a theoretical folder layout.

5. `docs/CODEMAP.md` is a helpful snapshot, not a source of truth when it
   becomes stale.

6. Update `docs/CODEMAP.md` when adding, removing, or renaming API endpoints,
   stores, major services, workflow nodes, agent tools, or database tables.

7. Project-scoped reads go through `backend/ontology/` (object/link/search
   facade, `views.inventory_wells` for the well tree). Do not add new
   unscoped `SELECT … FROM wells` paths; conn-only callers resolve the
   project with `ontology.resolve_project_id`.

### Backend Import Direction

Preferred dependency direction:
- `backend/api/` imports service or subsystem facades.
- `backend/services/` may import `backend/database/` and `backend/petrophysics/`.
- `backend/petrophysics/` must not import FastAPI, app services, project state,
  or database code.
- `backend/workflow/` and `backend/agent/` may use internal modules, but other
  subsystems should depend on their public service/facade modules when possible.

Services should not import FastAPI request/response types. If API-specific
translation is needed, keep it in `backend/api/`.

---

## Registry and Discovery Rules

Use automatic discovery where the codebase already uses it.

Examples in the current repo:
- frontend workflow node discovery via `import.meta.glob(...)`
- frontend template/feature registries that already glob modules
- backend petrophysics registries that use `pkgutil` discovery

Rules:
1. If a feature already uses auto-discovery, preserve it.
2. If a feature uses an explicit registry today, update the registry instead of
   inventing a second discovery mechanism.
3. Do not claim that every new item must touch exactly one file. Some live
   systems require a registry update, tests, schema wiring, or manifest wiring.

---

## File Size and Composition Rules

Favor cohesion over arbitrary line counts. This section supersedes the
"80-line rule" previously claimed in `docs/CODEMAP.md`.

Guidelines:
- Prefer under 120 lines for simple components, hooks, helper modules, and
  route files.
- Prefer under 200 lines for orchestrators, stores, and service modules.
- Split a file when it has multiple responsibilities, unrelated exports, or is
  getting hard to review and test.
- Do not split files solely to satisfy an arbitrary number if the result makes
  navigation worse.

Composition rules:
- One primary responsibility per file.
- Helper functions, local types, and tiny colocated utilities are allowed when
  they support that primary responsibility.
- Registry files and package entrypoints may export multiple items.

---

## Data Model Rules (mandatory)

- One unit system per project (`ft` or `m`) in `projects.unit_system`.
  All data converted on load. Originals belong in `_original` columns.
  Never hardcode meters. Never do ad hoc runtime unit conversion.
- Five-step null resolution pipeline on every loaded curve.
  Never silently drop values. Flag with `quality_flag`.
  Gaps go to `depth_gaps`. Never insert phantom rows.
- Curves attach to wells through datasets only. Never directly.
- `curve_data` has exactly seven columns:
  `curve_id, depth, depth_original, value, value_original, unit_original,
  quality_flag`. `value`/`value_original` are nullable by design: the null
  pipeline stores NaN nulls as NULL flagged via `quality_flag`.
- `audit_log` is append-only. Never `UPDATE` or `DELETE` it.
- All IDs are UUIDs. Never introduce integer auto-increment IDs for domain
  entities.
- Every user-created table should support soft deletion with `is_active`
  unless the table is explicitly append-only.
- `vault_files` carries `project_id` (stamped on write, backfilled on open).
  `formation_tops` and `zone_datasets` carry no `project_id`; scope is
  always through the `wells` join.
- Zone datasets/slots are a known gap: hard-deleted, no `is_active` yet.
  New zone work must not extend hard deletion; the backfill is tracked work.

When changing schema or persistence logic, inspect nearby tests first.

### Project Database Rules

- DuckDB remains the only database engine.
- Keep app/global database concerns separate from active project database
  concerns. Follow existing connection helpers instead of opening new ad hoc
  connections.
- Project data belongs in project DuckDB files or project folders, not browser
  storage.
- Schema changes need migration/update logic and tests that open real DuckDB
  connections when persistence behavior changes.
- Never commit local project databases, WAL files, real LAS/DLIS data, or
  derived well-data exports.

### User Node Rules

- Project `UserNodes/` artifacts are user-authored and contract-driven.
- Do not hardcode project user nodes into core registries.
- When making user nodes agent-runnable, update the `.node.json` contract and
  validation/runtime path rather than bypassing the contract system.
- Preserve user-authored files unless the task explicitly asks to edit them.

---

## UI Rules (mandatory)

- No apply buttons for ordinary parameter changes. Changes should render live
  unless the action is destructive, long-running, or explicitly confirmatory.
- Preserve the current toolbar information architecture. Do not add or remove
  top-level toolbar actions casually. The live baseline is the `TopNav` plot
  menu plus Workflow / User Nodes / Dashboard entries with the purple agent
  affordance in `TopActions`; treat that as the architecture to preserve.
- Depth track is always leftmost. Do not make it deletable or reorderable.
- Agent output is always `#8B5CF6`. Never use that color for non-agent output.
- Interface text uses Inter. Numerical/data values use JetBrains Mono.
- Border radius is 6px across the product unless an existing local pattern
  clearly differs.
- Spacing should stay on a 4px grid.

Tailwind is the default styling path, but custom CSS is allowed when needed
for theme tokens, global typography, and third-party library overrides.

---

## Code Style Rules

- TypeScript strict mode is required.
- Do not introduce `any` unless you document why the type cannot be expressed
  reasonably in the local code.
- All React components are functional.
- Avoid prop drilling beyond two levels; prefer Zustand, context, or local
  composition patterns already used in the feature.
- Async operations need user-visible loading and error states.
- Prefer skeletons, committed-state placeholders, or inline status over
  spinners where the existing UX already follows that pattern.
- Error states shown to users must be plain English.
- Background persistence must never retry non-retryable errors. A 4xx fails
  once and stays dirty; a lost backend session heals exactly once via project
  re-open, then stops. Never build an unbounded retry loop.
- Database boundary code should catch and translate failures into typed errors
  or plain-English API responses. Do not leak raw internal exceptions to users.
- Python function signatures should have type hints.

---

## OSDU and PWLS Rules

- Alias builtin entries from PWLS JSON only. Never add them manually.
- PWLS source: `github.com/OSdu/PWLS`
- Every PWLS alias stores `pwls_property_id` and `pwls_tool_class`.
- Valid `source` values: `pwls`, `user_defined`, `community`, `file_declared`
- Never use `builtin` as a `source` value.
- Do not rename internal fields to match OSDU WKS names.
- Do not build OSDU ingestion in Phase 1 or 2.

---

## Curve Display Rules (D-116 to D-122)

- All curve colors come from the ClastOS palette system. No arbitrary curve
  colors in product logic.
- Color assignment order:
  1. Lookup `pwls_property_id -> overlay_group`
  2. First curve on track uses that group’s primary color
  3. Same-group additions use the next palette slot
  4. Different-type additions use that type’s primary color
  5. Exhausted palettes cycle at 60% opacity
- Resistivity depth sequence:
  `deep=#EF4444`, `medium=#F97316`, `shallow=#EAB308`
- NPHI is always reversed `0.45 -> -0.15`
- DT is always reversed `140 -> 40`
- RHOB and NPHI stay on the same panel in auto-layout
- Resistivity defaults to log `0.2 -> 2000`
- `curve_display_defaults` is the source of truth for display defaults.
  Do not hardcode scale defaults in UI components.

---

## Innovation Rules (D-122)

Permitted innovation must include a comment block:

```ts
// [INNOVATION] What this does
// Rationale: Why better than standard approach
// Flag: Review requested — ProductBible D-122
// Alternative: What the standard approach would have been
```

Never:
- Change primary color assignments casually
- Separate RHOB and NPHI in auto-layout
- Change reversed scales for NPHI or DT
- Introduce modal-heavy curve configuration without explicit product direction
- Introduce canvas loading spinners when the current pattern avoids them

---

## What Not to Build

- No new databases. DuckDB only.
- No servers that require separate installation.
- No `localStorage` or `sessionStorage` in the renderer.
- No icon libraries other than Lucide unless explicitly approved.
- No additional UI component library unless explicitly approved.

---

## Generated File and Artifact Hygiene

Do not edit or stage generated/local artifacts unless the task is specifically
about cleanup, build output, or packaging.

Examples:
- `__pycache__/`, `*.pyc`, `.coverage`, `htmlcov/`, `.pytest_cache/`
- `node_modules/`, `dist/`, `out/`, build bundles
- `.DS_Store`, IDE folders, logs, temp files
- `*.duckdb`, `*.duckdb.wal`, `project.lock`
- real `*.las`, `*.dlis`, exports, and reports

If such files appear in `git status`, leave them alone unless you created them
and cleanup is safe.

---

## Testing Rules

- Every new loader or parser behavior should have unit coverage.
- Every new DuckDB persistence behavior should have integration coverage.
- Every user-visible UI change should add or update frontend tests when the
  surrounding feature already has a test harness.
- Pixi rendering changes need a regression test that constructs real Pixi
  objects under the shared canvas-2d stub: raw `var()` theme tokens must
  never reach Pixi (resolve through `resolvePixiColor`/`hexToTint` first).
- Test files should stay near the code they cover when practical.
- Do not stop at “typechecks pass” if behavior changed.

Minimum validation before calling a task complete:
- Frontend changes: `npm run typecheck` and relevant `vitest` coverage
- Backend changes: relevant `pytest` coverage
- Cross-stack changes: run both relevant frontend and backend tests

Canonical commands:
- Frontend typecheck: `npm run typecheck`
- Frontend lint: `npm run lint`
- Frontend tests: `npm run test:frontend`
- Backend tests: `npm run test:backend`
- Backend ML tests (torch/boosters, serial by design): `npm run test:backend:ml`
- Full suite: `npm run test:full`
- DesignerUX validation: `cd DesignerUX && npm run lint`
- Doc reference check: `npm run docs:check`
- Generated doc freshness: `npm run docs:verify`
- Regenerate derived docs: `npm run docs:generate`

`npm run docs:check` and `docs:verify` run on commit via lint-staged. A stale
path reference in `AGENTS.md` or `docs/*.md`, or an out-of-date generated
index, fails the commit.

Run the full suite when:
- the task spans both stacks broadly
- schema and persistence behavior changed significantly
- the user asks for full validation

Never declare success if you did not run the checks you are claiming.

---

## Commit Format

Use conventional commits when creating a commit:

`type(scope): short description`

Types:
- `feat`
- `fix`
- `refactor`
- `test`
- `docs`
- `chore`

Common scopes:
- `frontend`
- `backend`
- `database`
- `canvas`
- `loader`
- `agent`
- `workflow`
- `build`

`wip(...)` is allowed for temporary local checkpoints, but it is not the
default required format.

---

## Git and Handoff Rules

- Do not auto-commit at the end of every session.
- Only commit when the user asks, the task explicitly includes a commit, or the
  workflow you are following requires one.
- Never stage unrelated changes.
- Prefer staging only the files you intentionally changed.
- If the worktree is dirty, do not overwrite or revert user changes unless the
  user explicitly asks.

At handoff, always report:
1. What changed
2. What tests or checks you ran
3. Any remaining risks, follow-ups, or assumptions

---

## How to Ask For Help

State ambiguity explicitly before proceeding.
Do not make silent assumptions about petrophysics behavior.
Flag conflicts with the Product Bible immediately.
For domain interpretation decisions, ask instead of guessing.
