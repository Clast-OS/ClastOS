# AGENTS.md — ClastOS Agent Constitution

This file is read by all AI coding agents working on this repository.
Follow every instruction here. Do not deviate without explicit instruction.

---

## What ClastOS Is

ClastOS is an open-source petrophysics operating system — a local-first,
AI-native desktop application for well log interpretation, data management,
and subsurface analysis. Built as an Electron app with a React/TypeScript
frontend and a Python backend.

Full product specification: docs/ProductBible.md
Read it before touching any data model, UI, or architecture decision.
Every decision in that document is locked. Do not introduce alternatives
without flagging them explicitly.

---

## How to Start Every Session

Do these steps in order. Do not skip any.

1. Read this file completely
##2. Read HANDOFF.md — pick up exactly where the last agent stopped
##3. Read docs/CODEMAP.md — use it to find files, never explore the filesystem
##4. Run tests to confirm clean starting state:
     cd backend && python -m pytest tests/ -v -q
     npm run typecheck --silent
5. Only then write code

##Do NOT use find, ls, or cat to explore the codebase.
##CODEMAP.md tells you where everything is.
##if a file is not in CODEMAP, ask before touching it.

---

## Technology Stack

Frontend:
- Electron (application shell)
- React 18 + TypeScript
- shadcn/ui (component library)
- Tailwind CSS (utility classes only — no custom CSS unless necessary)
- Pixi.js (canvas rendering — WebGL)
- React Flow (workflow graph)
- Zustand (state management)

### Zustand Rules (MANDATORY)

1. **Always use selectors** when consuming stores. Never call `useXxxStore()`
   without a selector argument. The ESLint rule `no-restricted-syntax` enforces this.
   ```typescript
   // WRONG — subscribes to ALL state changes, causes unnecessary re-renders:
   const { currentView, setCurrentView } = useAppStore();

   // CORRECT — single field:
   const currentView = useAppStore((s) => s.currentView);

   // CORRECT — multiple fields:
   import { useShallow } from 'zustand/react/shallow';
   const { currentView, setCurrentView } = useAppStore(
     useShallow((s) => ({ currentView: s.currentView, setCurrentView: s.setCurrentView }))
   );
   ```

2. **Never define React components inside other components.** Inner function
   components get a new reference on every render, causing React to unmount/remount
   them. This silently cancels browser-native drag operations and breaks interactive
   flows. Always define components in their own files.

3. **Run before every commit:**
   ```bash
   npm run typecheck && npm run lint && npm run test
   ```

Backend:
- Python 3.11+
- DuckDB (embedded database — no server)
- FastAPI (local API server)
- numpy / scipy / sklearn (computation)

Package managers:
- npm for frontend
- pip --break-system-packages, or uv, for Python

---

## Project Structure (canonical — always matches CODEMAP.md)

```
/clastos/
  /src/
    /main/                      <- Electron main process
    /renderer/
      /features/                <- ONE FOLDER PER PRODUCT FEATURE
        /crossplot/
          CrossplotEngine.ts    <- Pixi.js rendering only
          CrossplotPanel.tsx    <- UI only
          crossplotStore.ts     <- state only
          crossplotApi.ts       <- fetch calls only
          types.ts              <- interfaces
          index.ts              <- public exports only
          /templates/           <- one file per chart template
          /filters/             <- one file per filter type
          /trendlines/          <- one file per trendline type
        /wellCanvas/
          CanvasEngine.ts
          WellCanvasView.tsx
          canvasStore.ts
          canvasApi.ts
          types.ts
          index.ts
          /trackTypes/          <- one file per track type
          /fills/               <- one file per fill type
        /workflow/
          WorkflowView.tsx
          workflowStore.ts
          types.ts
          registry.ts
          index.ts
          /nodes/               <- one file per node type
            /source/
            /qc/
            /petrophysics/
            /ml/
            /visualization/
            /output/
      /components/              <- shared UI components only
      /views/                   <- top-level view shells (thin wrappers)
      /lib/                     <- backendClient.ts, utils.ts
      /stores/                  <- global stores only:
                                   appStore, projectStore,
                                   authStore, loadingStore
                                   Feature stores live in /features/
  /backend/
    /api/                       <- THIN ROUTES ONLY (max 20 lines per route)
    /services/                  <- business logic, knows DuckDB, not FastAPI
    /petrophysics/              <- PURE FUNCTIONS, numpy in/out, no IO
      /crossplot_templates/     <- one file per chart template
      /equations/
        /vshale/                <- one file per equation
        /porosity/
        /saturation/
        /permeability/
        /depth_shift/
      /qc/                      <- one file per QC check
    /loaders/                   <- LAS, DLIS parsers
    /database/                  <- schema, connection, migrations
    /vault/                     <- immutable file store
  /docs/
    ProductBible.md
    CODEMAP.md                  <- updated by every agent on handoff
    HANDOFF.md                  <- updated by every agent on handoff
    /api_contracts/             <- endpoint contracts (backend to frontend)
```

---

## Three-Layer Architecture (mandatory)

Every piece of backend code belongs in exactly one layer.
Wrong layer = bug, not style issue.

LAYER 1 — backend/petrophysics/
  Pure science. No FastAPI. No DuckDB. No IO of any kind.
  Inputs/outputs: numpy arrays or plain Python dicts.
  Must be independently testable with zero app context.

LAYER 2 — backend/services/
  Business logic. Knows DuckDB. Does NOT know FastAPI.
  Calls petrophysics for computation.
  Never imports from fastapi. Never uses Request/Response types.

LAYER 3 — backend/api/
  Routes only. Validate request. Call service. Return response.
  Maximum 20 lines per route function.
  No SQL. No numpy. No computation of any kind.

  CORRECT — thin route:
    @router.post("/crossplot/trendline/classical")
    async def classical_trendline(req: TrendlineRequest):
        data = crossplot_service.get_data(req.well_ids, req.x_curve)
        result = regression.fit_trendline(data["x"], data["y"], req.type)
        return result

  WRONG — fat route (never do this):
    @router.post("/...")
    async def handler(req):
        conn = get_connection()
        rows = conn.execute("SELECT ...").fetchall()
        x = np.array([r[0] for r in rows])
        ... 60 more lines of computation ...

A route longer than 20 lines = logic that belongs in a service.
Move it before committing.

---

## Registry Pattern (mandatory for all extensible features)

Every discrete unit of domain knowledge is a self-contained file
exporting one named object. Discovery is automatic.
Adding a new item = adding one file. Zero other changes.

BACKEND — each file exports one EQUATION, TEMPLATE, or NODE object:

  # backend/petrophysics/equations/vshale/larionov_old.py
  from dataclasses import dataclass
  import numpy as np

  @dataclass
  class VshaleEquation:
      id: str
      name: str
      description: str
      reference: str

  EQUATION = VshaleEquation(
      id="vshale_larionov_old",
      name="Larionov (1969) Old Rock",
      description="For consolidated/older formations.",
      reference="Larionov, 1969"
  )

  def compute(gr: np.ndarray, gr_clean: float,
              gr_shale: float) -> np.ndarray:
      igr = np.clip((gr - gr_clean) / (gr_shale - gr_clean), 0, 1)
      return 0.33 * (2 ** (2 * igr) - 1)

BACKEND __init__.py — auto-discovers all files in folder:

  import pkgutil, importlib
  from pathlib import Path
  _registry: dict = {}
  for _, name, _ in pkgutil.iter_modules([str(Path(__file__).parent)]):
      if name.startswith("_"): continue
      mod = importlib.import_module(f"backend.petrophysics.equations.vshale.{name}")
      if hasattr(mod, "EQUATION"): _registry[mod.EQUATION.id] = mod
  def get_all(): return list(_registry.values())
  def get_by_id(eq_id): return _registry.get(eq_id)

FRONTEND — each file exports one template/node/filter/trendline:

  // src/renderer/features/crossplot/templates/neutron_density_slb.ts
  export const template: CrossplotTemplate = {
    id: 'neutron_density_slb',
    name: 'Neutron-Density (SLB Limestone Matrix)',
    vendor: 'SLB',
    xQuantityType: 'neutron_porosity',
    yQuantityType: 'bulk_density',
    xAxis: { min: 0.45, max: -0.15, reversed: true, log: false },
    yAxis: { min: 2.95, max: 1.95, reversed: true, log: false },
    referenceLines: [
      { name: 'Sandstone', color: '#F59E0B', style: 'solid',
        points: [{ x: -0.02, y: 2.65 }, { x: 0.38, y: 1.99 }] },
      { name: 'Limestone', color: '#94A3B8', style: 'solid',
        points: [{ x: -0.08, y: 2.71 }, { x: 0.42, y: 1.96 }] },
      { name: 'Dolomite',  color: '#06B6D4', style: 'solid',
        points: [{ x: 0.02,  y: 2.87 }, { x: 0.42, y: 2.32 }] }
    ]
  }

FRONTEND index.ts — auto-discovers all files in folder:

  const modules = import.meta.glob('./*.ts', { eager: true })
  const registry = new Map<string, CrossplotTemplate>()
  for (const path in modules) {
    const mod = modules[path] as any
    if (mod.template) registry.set(mod.template.id, mod.template)
  }
  export const getAll = () => Array.from(registry.values())
  export const getById = (id: string) => registry.get(id)
  export const getForAxes = (x: string, y: string) =>
    getAll().filter(t => t.xQuantityType === x && t.yQuantityType === y)

RULE: A new contributor adding an equation, template, or node
touches exactly ONE file. More than one file = wrong architecture.

---

## File Size Rules (non-negotiable)

Maximum 80 lines per file. No exceptions.
A file exceeding 80 lines must be split before committing.

Every file exports exactly ONE of:
  - One pure function (equation, filter, QC check)
  - One class (engine, service)
  - One config object (template, preset, default)
  - One React component
  - One Zustand store slice

Only registry discovery files (__init__.py and index.ts) are
exempt from the 80-line rule.

---

## Data Model Rules (mandatory)

- One unit system per project ('ft' or 'm') in projects.unit_system.
  All data converted on load. Originals in _original columns.
  Never hardcode meters. Never do runtime unit conversion.
- Five-step null resolution pipeline on every loaded curve.
  Never silently drop values. Flag with quality_flag.
  Gaps go to depth_gaps table. Never insert phantom rows.
  Check null_value_registry and curve_type_ranges before writing.
- Curves attach to wells through datasets only. Never directly.
- curve_data has exactly seven columns:
  curve_id, depth, depth_original, value, value_original,
  unit_original, quality_flag. Do not add columns.
- audit_log is append-only. Never UPDATE or DELETE it.
- All IDs are UUIDs. Never integer auto-increment.
- Every user-created table has is_active (soft delete).
  Never hard delete from the database.

---

## UI Rules (mandatory)

- No apply buttons. All changes render in real time.
- Toolbar contains exactly four items. Do not add more.
- Depth track is always leftmost. Cannot be deleted or moved.
- Agent output is always #8B5CF6 (agent purple).
  Never use for anything not AI-generated.
- Interface text: Inter. Numerical/data values: JetBrains Mono.
- Border radius: 6px on all components.
- Spacing: multiples of 4px only.

---

## Code Style Rules

- TypeScript strict mode. No `any` without explicit written justification.
- All React components are functional. No class components.
- No prop drilling more than two levels. Use Zustand.
- Async operations have loading states (skeleton screens, never spinners).
- Error states show plain-English messages. No raw error codes to users.
- Every function touching the database wrapped in try/catch.
- Python type hints on all function signatures.

---

## OSDU and PWLS Rules

- aliases builtin entries from PWLS JSON only. Never add manually.
- PWLS source: github.com/OSdu/PWLS — sync on app update.
- Every PWLS alias stores pwls_property_id and pwls_tool_class.
- source values: pwls / user_defined / community / file_declared.
  Never 'builtin'.
- Do not rename internal fields to match OSDU WKS names.
- Do not build OSDU ingestion in Phase 1 or 2. Phase 3 only.

---

## Curve Display Rules (D-116 to D-122)

- All curve colors from ClastOS palette system. No arbitrary hex.
- Color assignment order:
  1. Lookup pwls_property_id → overlay_group
  2. First curve on track: primary color for that group
  3. Same group addition: next palette slot
  4. Different type addition: that type's primary color
  5. Exhausted: cycle at 60% opacity
- Resistivity depth sequence (D-118):
  deep=#EF4444, medium=#F97316, shallow=#EAB308. Always.
- NPHI: always reversed 0.45 to -0.15. Never forward.
- DT: always reversed 140 to 40. Never forward.
- RHOB and NPHI always on same panel in auto-layout (D-121).
- Resistivity always log 0.2-2000 by default (D-116).
- curve_display_defaults is the only source of truth for defaults.
  Never hardcode scale values in components.

---

## Innovation Rules (D-122)

Permitted — implement and add comment block:
  // [INNOVATION] What this does
  // Rationale: Why better than standard approach
  // Flag: Review requested — ProductBible D-122
  // Alternative: What the standard approach would have been

Forbidden — never:
- Change primary color assignments (GR=green, RT=red, etc.)
- Separate RHOB and NPHI in auto-layout
- Change reversed scales for NPHI and DT
- Modal dialogs for curve configuration
- Loading spinners on canvas

---

## What Not to Build

- No new databases. DuckDB only.
- No servers requiring separate installation.
- No localStorage or sessionStorage (not in Electron renderer).
- No CSS frameworks other than Tailwind.
- No icon libraries other than Lucide.
- No UI component libraries other than shadcn/ui.

---

## Testing Rules

- Every loader function has unit tests with edge cases.
- Every DuckDB operation has integration tests.
- Every UI component has at minimum a render test.
- Test files next to source with .test.ts / .test.tsx suffix.
- Run tests before declaring any task complete.
- Never commit code that breaks existing tests.

---

## Commit Format

type(scope): short description

Types: feat, fix, refactor, test, docs, chore
Scopes: frontend, backend, database, canvas, loader, agent, build

---

## Handoff Rule (mandatory — runs at end of every session)

When you complete a task OR are running low on context,
execute ALL of these steps without being asked:

1. Run all tests. Fix any failures you introduced.
     cd backend && python -m pytest tests/ -v -q
     npm run typecheck --silent

2. Update HANDOFF.md:
     Last agent: [Codex / Antigravity]
     Completed:
       - bullet list of what was done this session
     Next:
       - bullet list of what remains, in order
     Warnings:
       - anything the next agent must know before starting

3. Update docs/CODEMAP.md:
   - Add any new files
   - Add any new endpoints with file:line
   - Add any new tables
   - Add any new store fields
   Use grep to verify accuracy. Never update from memory.

4. Commit:
     git add -A
     git commit -m "wip(scope): TASK-XXX — [one line status]"

Do this automatically. Do not ask for permission.
Do not wait to be reminded. This is not optional.

---

## How to Ask For Help

State ambiguity explicitly before proceeding.
Do not make silent assumptions.
Flag conflicts with the Product Bible immediately.
For petrophysics domain decisions: always ask, never guess.
