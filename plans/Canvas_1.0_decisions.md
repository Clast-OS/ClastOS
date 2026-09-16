# Canvas_1.0 — Decision Log

Tracks every decision shaping the new canvas build: what was decided, why,
when, and what is still open. Newest entries go on top within each section.
Related checklist: `plans/Canvas_1.0_parity_checklist.md`.

## Locked decisions

### D-16 — Legacy visual parity pass on the renderer (2026-09-16, built)
`PixiStaticHost` rewritten to lift the classic tree's visual constants and
algorithms verbatim: multi-well grouping by first-curve wellId with separator
gap + blue centred separators, depth-track stacked header (8-char well name,
unit, 1:N scale, DEPTH) with ft/m tick ladders (120px majors, /5 minors ≥6px),
minimap strip with blue edge accent, classic curve headers (accent rect,
2px scale line, centered name, min/unit/max, live value at cursor), shading
strips (21px solid/split with readable labels), grid configs (major/minor/
custom + log decade ticks + horizontal at resolved interval + z-order
reserved), all fill modes via ported pure helpers (`fillSegments.ts`:
buildRefSegments/buildPolySegments/interpolateValueAtDepth — crossover split
polys), formation tops with confidence colors + depth labels, zone blocks in
dom-overlay tint, crosshair green during zone creation, viewport clip rules
and polyline hit-testing via segment distance (8px). Wheel math now matches
canvasHandleWheel (0.2× pan, cursor-anchored 1.1/0.9 zoom, min span 1).
Unit system comes from the project store. Checklist boxes stay unchecked
pending the owner's side-by-side sign-off.

### D-09 — Naming: tree `features/canvas-1.0/`, plot type `canvas_1_0` (2026-09-10, decided in build)
Resolves O-01. Display name "Canvas 1.0", Logs menu group, beside `well_canvas`.
Rationale: the project name is Canvas_1.0; a `well_canvas_v2` key would read
as a minor revision of the same thing, while this is a separate tree with a
cutover at the end.

### D-10 — Reuse edges, own the middle (2026-09-10, decided in build)
Canvas_1.0 reuses: persisted document + `CurveData` model types
(`canvas-engine/models.ts`, untouched), backend endpoints (`/canvases`,
`/curve-data`), shared selection encoding (`wellId|depth`), `fetchBackendJson`,
`PlotRegistration` shape. It owns: document/selection/viewport types for
view-local state, the `CanvasHost` seam, the zustand store, the leaf
renderer, the view shell. Rationale: reuse is limited to versioned contracts
(backend API, persisted JSON, shared encodings) and pure types — never
behavior from the frozen tree, so old-tree bugs cannot leak in.

### D-11 — Slice 1 scope: static single-panel render (2026-09-10, built)
Implemented: registration + shell (picker/loading/error/empty states), list + open
+ curve-data load with visible states, `PixiStaticHost` (depth ruler with
interval ladder, grid thirds, polylines with null/-9999 breaks, selection
bands, hover-depth readout), explicit mount/destroy with zero listeners left
(`onCursorDepth` unsubscribe verified by construction), 19 tests
(projection math, registration, api client), typecheck + lint clean.
Deliberately deferred: multi-well grouping, fills, headers, zones, all
navigation/interaction, writes (create/edit/delete stay on classic),
templates, agent/property integrations. Each maps to checklist items left
unchecked.

### D-12 — Zone domain is shared, not forked (2026-09-10, decided in build)
`zonesTrackStore`, `zonesApi`, op builders (`zonesTrackGestures`), slot
colors and `ZoneDataset/Slot` types are imported from the frozen tree as a
shared zone domain — the same way both canvases share the backend zones API.
Rationale: zones are a domain of their own, not canvas internals; forking
them would create two zone truths. Zone *rendering* (Pixi blocks) and zone
*gestures* (creation state machine, boundary drag) are owned by Canvas_1.0.
Simplifications taken: auto-named datasets (`zonation_N`, viewport envelope)
instead of the create dialog; no subzone-ops UI, no journal view; undo kept.

### D-13 — One canvas per pane; global active canvas (2026-09-10, known limitation)
Slice-2 tabs switch the store-global active canvas, so two Canvas_1.0 panes
cannot hold different canvases at once (old-vs-new side-by-side is unaffected
— separate stores). Per-pane binding via `plotInstanceStore` is the defined
next step (O-04). Also deferred: minimap drag, curve hover tooltip, grid
options UI, bulk scale set, tab rename/reorder, baseline drag, Ctrl+D/Tab/N
shortcuts, formation-tops import/delete, agent dispatch targeting v1,
user-node launch/sync, binding an existing zone dataset to a track.

### D-15 — Zero-question open; drops frame themselves (2026-09-10, built on feedback)
Opening Canvas 1.0 with no canvas bound auto-opens straight into the obvious
well (classic active well, else the only project well): reuse its canvas if
one holds its curves, else build backend auto-layout. Template menu
pre-fills the same resolved well (still overridable). Drops onto an empty
canvas frame the dropped curve's own depth range — previously the viewport
stayed 0–1000 and successful drops looked broken. Drop-created canvases
persist into the pane config so reload keeps them.Store: full CRUD + track/curve/viewport/selection mutations + debounced
POST/PUT/DELETE writes. Host: stacked multi-panel layout, headers, all fill
modes with crossover splits, Pixi zone blocks, formation tops, crosshair,
minimap strip, hitTest/depthAt queries. View: tabs, toolbar (new/templates/
save status/crosshair), context menus, full keyboard map, curve + zonation
drops, jump dialog, zone creation + boundary drag, tops loading.
Properties: document/track/curve/shading/zones sections. 27 tests green,
typecheck + lint clean. Checklist boxes stay unchecked for the owner's
visual sign-off pass.

### D-01 — Strangler fig, not rewrite-in-place (2026-09-10, agreed)
Build the new canvas beside the old one; cut over only on demonstrated parity.
Rationale: the canvas breaks on unrelated changes because six layers share
mutable state with no contract. Rewriting in place repeats the failure mode
(no safe rollback, parity target moves while building).

### D-02 — Old canvas frozen (2026-09-10, agreed)
No new features in `features/canvas/`, `features/canvas-engine/` (well-log
parts), `features/wellCanvas/`, `views/WellCanvas*`, `stores/` canvas slices,
`plots/*/`. Bug fixes only, so the parity target stays fixed.

### D-03 — Keep Pixi.js (2026-09-10, decided after trade-off review)
The rewrite targets architecture (state, seams, lifecycle), not pixels.
Rationale: the workload is dense depth-indexed polylines + 10k-point scatters
at 60fps; the team already paid the WebGL learning cost; Canvas2D would need
an enforced point budget and a from-zero renderer rewrite; SVG cannot hold
this data density. Constraint accepted with it: WebGL context budget
(one Pixi Application per pane max, explicit `destroy()`, counted while
old + new panes sit side by side).

### D-04 — Side-by-side coexistence (2026-09-10, chosen)
V2 registers as a new plot type next to `well_canvas` so old and new panes
can sit side by side on the same data. Rejected: global flag (no A/B),
per-project flag (migration bookkeeping for zero benefit).

### D-05 — Backend reused unchanged (2026-09-10, chosen)
Both versions read/write `canvas_documents`, zones, curve-data, auto-layout,
and display-defaults APIs. No migration, no forked data, live A/B on the
same canvas. Rejected: clean-slate document model + migrator (freedom not
worth the risk while parity is the goal).

### D-06 — Removal is last, user-gated (2026-09-10, stated requirement)
Old tree is deleted only after explicit sign-off that Canvas_1.0 covers all
needed functionality. Cutover keeps `well_canvas_legacy` for one release
(see checklist cutover criteria).

### D-07 — Parity checklist is the contract (2026-09-10, requested)
`plans/Canvas_1.0_parity_checklist.md` enumerates every current behavior
(R rendering, I interactions, S state, G integrations) with old-code
references and acceptance criteria. Items are checked only on demonstrated
behavior, never on code-read.

### D-08 — Seams before pixels (2026-09-10, proposed sequence)
Build order: interaction inventory (done, in checklist) → `CanvasDocument`
model type + `CanvasHost` interface (`mount`/`destroy`/capabilities) +
selection/events contract → vertical slices (static render → nav/selection →
DnD/track ops → zones → agent sync → persistence/templates) → cutover.

## Open questions

### O-01 — Registration type name
Candidates: `well_canvas_v2` (consistent with existing `well_canvas` key) vs
`canvas_1_0` (matches the project name "Canvas_1.0"). Display name in both
cases: "Canvas 1.0". Decision needed before the first slice registers.

### O-02 — Feature vertical ownership
Should the `views/WellCanvas*` shell components move into the new feature
tree so Canvas_1.0 owns its full vertical (engine stays shared)? Deferred
until seams (D-08) are drawn; both layouts work with the checklist.

### O-03 — What counts as "demonstrated" per checklist item
Proposal: manual side-by-side pass on the same canvas + existing test-suite
green against the new tree (ported where paths changed). Needs sign-off
before cutover begins.

## Constraints inherited from prior fixes (do not regress)
- C-01: single selection store (`appStore`); no second source of truth.
- C-02: explicit listener cleanup on every engine `destroy()`.
- C-03: no `as any` in new code; strict-mode-clean from the first commit.
- C-04: services raise domain errors, routes translate to HTTP (no
  `HTTPException` in business logic, new or old).
- C-05: `canvas_documents` API contract frozen (D-05 restated as a guard).
