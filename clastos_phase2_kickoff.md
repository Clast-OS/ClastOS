# ClastOS -- Phase 2 Kickoff

Read AGENTS.md first. Then read docs/ProductBible.md
Parts 14 through 20. Every decision in that document is locked.

---

## What Is Already Built (Phase 1 Complete)

- Electron app shell, toolbar, icon bar, status bar, 5 views
- Python/FastAPI backend, DuckDB, project creation, file lock, vault
- LAS loading pipeline -- 5-state flow, null resolution, PWLS aliases
- Project browser sidebar (always visible, left)
- Well Canvas (Cmd+2) -- Pixi.js WebGL:
  - Multi-curve tracks, log scale, reversed NPHI/DT
  - Color palette from PWLS property mapping
  - Properties Panel (right sidebar, real-time)
  - Canvas persistence in DuckDB (canvas_documents table)
  - Multiple named canvas tabs, inline scale editing
  - Drag-and-drop curves from project browser
  - Display templates (save/load)
- Developer Tools panel in Settings (Cmd+5)

## Test Well
- Project: Test
- Path: /Users/evaristo_ariza/test/ProjectsFolder/Test/project.duckdb
- Well: 15/9-19  well_id: 7c01446b-b61e-4dbf-a89e-cce0a0845c41
- Curves: AC, CALI, DEN, DEPT, GR, NEU, RDEP, RMED
- Depth: 102.2 -- 4636.5 m, 29,754 points per curve

---

## Handoff Rule (applies every session)

When you complete a task OR are running low on context:
1. Run all tests, fix any failures you introduced
2. git add -A
3. git commit -m "feat/wip(scope): TASK-0XX -- [status]"
4. Create or overwrite HANDOFF.md at repo root with:
   - Last agent, what was completed, where to resume, warnings
5. Do this automatically. Do not ask permission.

Every future session starts with:
  Read AGENTS.md then HANDOFF.md then continue.

---

## Phase 2 Task Sequence

Complete each task fully before starting the next.

TASK-024  Crossplot Engine          <- START HERE
TASK-025  Formation Tops
TASK-026  Workflow Engine Core
TASK-027  Petrophysical Nodes
TASK-028  Formation Evaluation Template
TASK-029  Command Palette (Cmd+K)
TASK-030  AI Orchestration Layer
TASK-031  Depth Shift Node
TASK-032  DLIS Loader
TASK-033  ML Nodes

---

## TASK-024 -- Crossplot Engine

### Vision

The ClastOS crossplot engine must be the most capable crossplot
tool in petrophysics software. The benchmark is not Techlog or IP --
it is Jupyter Scatter (20M points), regl-scatterplot, and Deepscatter.
These are the tools that set the standard for large-scale interactive
scatter plots. ClastOS must match them on performance and exceed them
on domain intelligence (mineral lines, PWLS-aware axes, formation tops
integration, multi-well color coding).

Pixi.js is already a WebGL engine. There is NO downsampling, NO point
limit, NO max_points parameter. Every data point is sent to the GPU.
A well with 29,754 points per curve is trivial. A 200-well project
with 5M+ points must also render at 60fps. The GPU handles it.

---

### Architecture Decision: Pixi.js GPU Batch Rendering

Instead of drawing individual circles with PIXI.Graphics (slow for
large datasets), use PIXI.ParticleContainer + PIXI.Sprite for points.
This uses GPU instancing -- all points are a single draw call.

```typescript
// CrossplotEngine.ts -- core approach

// Create a single 8x8 circle texture once
const circleTexture = createCircleTexture(app.renderer, 8)

// ParticleContainer for maximum GPU throughput
// Supports 1M+ particles at 60fps
const container = new PIXI.ParticleContainer(2_000_000, {
  position: true,
  tint: true,    // per-point color via tint property
  alpha: true,   // per-point opacity
  scale: false,  // all points same size (faster)
})

// For each data point:
const sprite = new PIXI.Sprite(circleTexture)
sprite.x = xPixel
sprite.y = yPixel
sprite.tint = colorHex      // depth/well/curve color
sprite.alpha = 1.0
sprite.anchor.set(0.5)
container.addChild(sprite)
```

This approach renders 2 million points as a single GPU draw call.
Zoom and pan trigger a full redraw by updating sprite x/y positions --
this is fast because position updates are batched to GPU memory.

Pre-allocate the maximum sprite pool on init. Reuse sprites
across re-renders rather than creating/destroying them.

---

### Backend -- Endpoints

#### GET /crossplot/data

No max_points. No downsampling. Return everything.

Query params:
- well_ids (required) -- comma-separated, supports multiple
  e.g. "well_ids=uuid1,uuid2,uuid3"
- dataset_ids (optional) -- comma-separated, filter to specific datasets
- x_curve (required) -- curve_id OR curve name/alias string
- y_curve (required) -- curve_id OR curve name/alias string
- color_curve (optional) -- curve_id OR curve name/alias string
- depth_from (optional)
- depth_to (optional)

Curve resolution (same for x, y, and color curve):
1. If valid UUID -> use as curve_id directly
2. Else resolve by name across ALL requested wells:
   a. Exact match curves.curve_name (case-insensitive)
   b. Match curves.curve_name_original
   c. Match via aliases table (original_name or standard_mnemonic)
   d. Match via pwls_properties.property_name ILIKE '%term%'
3. If multiple matches in a well -> pick highest point_count curve
4. If ambiguous across wells -> return ambiguous_matches[] for UI

Multi-well join logic:
For each well in well_ids:
  Find the best matching curve for x, y (and color if specified)
  Inner join curve_data on depth where all requested curves have
  valid values (quality_flag < 3, value != null)
  Tag each point with well_id and dataset_id

Response:
```json
{
  "wells": [
    {
      "well_id": "uuid",
      "well_name": "15/9-19",
      "color_assigned": "#10B981",
      "x_curve": { "curve_id": "...", "curve_name": "NEU", "unit": "V/V",
                   "resolved_via": "exact_match" },
      "y_curve": { "curve_id": "...", "curve_name": "DEN", "unit": "G/CC",
                   "resolved_via": "alias" },
      "color_curve": { "curve_id": "...", "curve_name": "GR", "unit": "GAPI" },
      "point_count": 29754
    }
  ],
  "points": [
    {
      "well_id": "uuid",
      "depth": 3640.0,
      "x": 0.28,
      "y": 2.31,
      "c": 45.2
    }
  ],
  "total_points": 87432,
  "x_range": { "min": -0.05, "max": 0.48 },
  "y_range": { "min": 1.92, "max": 2.91 },
  "c_range": { "min": 8.2, "max": 142.6 },
  "ambiguous_matches": []
}
```

Use DuckDB columnar queries for speed:
```sql
SELECT 
  cd_x.depth,
  cd_x.value as x,
  cd_y.value as y,
  cd_c.value as c,
  c_x.well_id
FROM curve_data cd_x
JOIN curve_data cd_y ON cd_y.curve_id = ? AND cd_y.depth = cd_x.depth
LEFT JOIN curve_data cd_c ON cd_c.curve_id = ? AND cd_c.depth = cd_x.depth
WHERE cd_x.curve_id = ?
  AND cd_x.quality_flag < 3
  AND cd_y.quality_flag < 3
  AND cd_x.value IS NOT NULL
  AND cd_y.value IS NOT NULL
```

Use numpy for any post-processing. Never row-by-row Python loops.
Return points as a flat array -- not nested objects per well.
The well_id on each point is sufficient for the frontend to
know which well it belongs to.

#### GET /crossplot/mineral-lines
(same as before -- no changes needed)

#### POST /crossplot/resolve-curve
Body: { "well_ids": ["uuid1", "uuid2"], "term": "bulk density" }
Returns all candidate curves matching the term across those wells.
Used by the frontend search dropdown.

Response:
```json
{
  "matches": [
    {
      "well_id": "uuid1",
      "well_name": "15/9-19",
      "curve_id": "...",
      "curve_name": "DEN",
      "curve_name_original": "RHOZ",
      "unit": "G/CC",
      "point_count": 29754,
      "resolved_via": "alias",
      "pwls_property": "bulk_density",
      "display_name": "Bulk Density"
    }
  ]
}
```

---

### Frontend -- Analysis Workspace

#### Layout

```
+------------------------------------------------------------------+
| Analysis Workspace                              [+ New Crossplot] |
+------------------------------------------------------------------+
|                                                                  |
|  +-- Dataset Drop Zone ----------------------------------------+ |
|  |  Drop wells or datasets here, or drag from Project Browser  | |
|  |                                                            | |
|  |  o 15/9-19 / Raw LAS  #### #10B981  [x]                     | |
|  |  o 31/2-7  / Run 2    #### #3B82F6  [x]                     | |
|  +------------------------------------------------------------+ |
|                                                                  |
|  +-- Axis Config ----------------------------------------------+ |
|  |  X  [search curve name or alias...  v]  log []  reverse [] | |
|  |  Y  [search curve name or alias...  v]  log []  reverse [] | |
|  |  Color by  [Depth v]  Range [     ]-[     ]                | |
|  +------------------------------------------------------------+ |
|                                                                  |
|  +-- Crossplot Canvas -----------------------------------------+ |
|  |                                                            | |
|  |         [Pixi.js WebGL scatter -- fills this area]          | |
|  |                                                            | |
|  +------------------------------------------------------------+ |
|                                                                  |
|  +-- Depth Filter ---------------------------------------------+ |
|  |  Depth  [        ] - [        ] m   [Apply]  [Clear]        | |
|  +------------------------------------------------------------+ |
+------------------------------------------------------------------+
```

#### Dataset Drop Zone

This is the multi-well entry point. Always visible at the top.

Drag sources (from Project Browser):
- Drag a WELL node -> loads that well's best matching curves for x/y
- Drag a DATASET node -> loads that specific dataset only
- Drag a CURVE node -> auto-assigns to X or Y axis
  (first curve dragged -> X, second -> Y, third -> color)

Drop behaviour:
- Dropping a well/dataset adds it to the active dataset list
- Each entry shows: well name, dataset name, color swatch, remove [x]
- Color is auto-assigned from a distinct color palette
  (not the curve palette -- these are WELL colors for the scatter)

Well color palette (distinct, high contrast on dark bg):
```
Well 1: #10B981  (emerald)
Well 2: #3B82F6  (blue)
Well 3: #F59E0B  (amber)
Well 4: #EF4444  (red)
Well 5: #8B5CF6  (violet)
Well 6: #06B6D4  (cyan)
Well 7: #EC4899  (pink)
Well 8: #84CC16  (lime)
```
When Color by = "Well", each point is colored by its well's color.
This is the default for multi-well crossplots.

Drop zone visual states:
- Default: dashed border #2D3748, text "Drop wells or datasets here"
- Drag over: solid border #3B82F6, blue tint background
- Has datasets: compact list mode, border collapses to 1px

#### Axis Selector (searchable)

The X and Y dropdowns are intelligent:

When user types:
- Shows matches across ALL loaded datasets simultaneously
- Groups results by well:
  ```
  15/9-19
    DEN -- Bulk Density -- G/CC -- 29,754 pts  (matched via alias)
    RHOZ -- Bulk Density -- G/CC -- 29,754 pts  (matched via name)
  31/2-7
    RHOB -- Bulk Density -- G/CC -- 18,203 pts  (matched via PWLS)
  ```
- If same PWLS property found in multiple wells -> auto-selects all
  and shows "Using bulk_density from 2 wells"
- If different curves found per well -> shows warning
  "Different resolutions per well -- verify compatibility"

Axis options per axis:
- log scale toggle (checkbox) -- defaults on if curve is resistivity
- reversed toggle (checkbox) -- defaults on if curve is NPHI or DT
These are applied to the axis scale, not the data.

On axis change: re-fetch data immediately, re-render.
No Apply button. Live.

#### Color By Options

```
Depth        -- continuous blue->red ramp (default single well)
Well         -- one color per well (default multi-well)
[Curve name] -- continuous ramp by third curve value
Formation    -- one color per formation top zone (Phase 3)
Quality Flag -- green=good, yellow=suspect, red=bad
```

When Color by = Curve:
- User picks a curve from the same searchable dropdown
- Color ramp: user can choose from presets:
  - Blue->Red (default)
  - Viridis
  - Grayscale
  - Diverging (blue->white->red, good for deviations from mean)
- Range filter: [min]-[max] inputs
  Points outside range: 10% opacity
  Points inside range: full opacity + 1px larger radius

#### Pixi.js Crossplot Canvas

Create src/renderer/canvas/CrossplotEngine.ts

Core rendering using PIXI.ParticleContainer for GPU batch rendering.
No individual Graphics.drawCircle() calls for scatter points.
Use sprite instancing -- one draw call for all points of a given well.

One ParticleContainer per well (allows per-well show/hide toggle).

```typescript
class CrossplotEngine {
  private app: PIXI.Application
  private wellContainers: Map<string, PIXI.ParticleContainer>
  private circleTexture: PIXI.Texture
  private mineralLineGraphics: PIXI.Graphics
  private axisGraphics: PIXI.Graphics
  private viewport: CrossplotViewport  // x/y domain + pixel mapping

  // Pre-allocate sprite pool
  private spritePool: Map<string, PIXI.Sprite[]>
  
  render(data: CrossplotData, config: CrossplotConfig): void {
    this.updateAxes()
    this.updateMineralLines()
    for (const well of data.wells) {
      this.renderWell(well, data.points.filter(p => p.well_id === well.well_id))
    }
  }
  
  private renderWell(well: WellMeta, points: CrossplotPoint[]): void {
    const container = this.getOrCreateContainer(well.well_id)
    // Reuse existing sprites, update positions and tints
    // Only create new sprites if more points than pool size
    for (let i = 0; i < points.length; i++) {
      const sprite = this.getSprite(well.well_id, i)
      sprite.x = this.xToPixel(points[i].x)
      sprite.y = this.yToPixel(points[i].y)
      sprite.tint = this.getPointColor(points[i])
      sprite.visible = this.isVisible(points[i])
    }
  }

  zoom(factor: number, centerX: number, centerY: number): void {
    // Update viewport domain, re-render all points
    // 60fps because it's just position updates on existing sprites
  }

  pan(dx: number, dy: number): void {
    // Shift viewport, re-render
  }
}
```

Axes and grid:
Axes drawn with PIXI.Graphics (SVG-quality lines).
Tick marks and labels use PIXI.Text pooling.
For log scale axes: draw ticks at decade positions (0.2, 1, 10, 100...)
Grid lines: #1E2530 at 30% alpha.

Mineral lines:
Drawn as PIXI.Graphics lines on top of points.
Only shown when PWLS quantity_type of X=neutron_porosity
and Y=bulk_density (classic RHOB vs NPHI).
Lines are always re-drawn on top after point rendering.

#### Interactions

Hover:
On mousemove, find nearest point using spatial index (simple grid
bucketing -- divide canvas into 50x50 cells, each cell stores
point indices). Nearest point within 12px shows tooltip:

```
+--------------------+
| 15/9-19            |
| Depth:  3,672.4 m  |
| NEU:    0.284 V/V  |
| DEN:    2.312 G/CC |
| GR:     45.2 GAPI  |  (if color curve set)
+--------------------+
```

Click point:
Emits event to Well Canvas -- canvas crosshair moves to that depth.
Only works for single-well mode (depth is unambiguous).
In multi-well mode: asks user which well to navigate to.

Box select:
Hold Shift + drag to draw a selection rectangle.
Selected points highlight (white outline, 1px).
Status bar shows: "243 points selected"
Right-click selection -> "Highlight in Well Canvas" /
"Export selected depths" / "Filter to selection"

Scroll: zoom centered on cursor
Drag: pan
Double-click: fit all data in view

#### Show/Hide Wells

Each well in the Dataset Drop Zone has a visibility toggle (eye icon):
Clicking it hides/shows that well's ParticleContainer.
Instant -- no re-fetch needed.
Hidden wells shown as ~~strikethrough~~ in the legend.

#### Legend

Bottom-right of canvas (can be dragged):
- In "Color by Well" mode: colored squares + well names
- In "Color by Depth/Curve" mode: color ramp bar with min/max labels
- Mineral line names + colors (if visible)
- Point count: "87,432 points across 3 wells"

---

### CrossplotStore

```typescript
// src/renderer/stores/analysisStore.ts

interface CrossplotDataset {
  wellId: string
  wellName: string
  datasetId: string | null    // null = all datasets for well
  datasetName: string
  color: string               // well color assignment
  visible: boolean
}

interface CrossplotConfig {
  chartId: string
  name: string
  
  // Datasets (multi-well)
  datasets: CrossplotDataset[]
  
  // Axes
  xCurve: string | null       // curve_id or resolved name
  yCurve: string | null
  colorCurve: string | null
  
  xLog: boolean
  yLog: boolean
  xReversed: boolean
  yReversed: boolean
  
  colorBy: 'depth' | 'well' | 'curve' | 'quality'
  colorRamp: 'blue_red' | 'viridis' | 'grayscale' | 'diverging'
  colorMin: number | null
  colorMax: number | null
  
  // Filters
  depthFrom: number | null
  depthTo: number | null
  
  // Options
  showMineralLines: boolean
  pointSize: number           // 2-8px, default 3
}

interface AnalysisStore {
  charts: CrossplotConfig[]
  activeChartId: string | null
  crossplotData: Map<string, CrossplotData>  // chartId -> fetched data
  
  addChart: (config: Omit<CrossplotConfig, 'chartId'>) => string
  removeChart: (chartId: string) => void
  setActiveChart: (chartId: string) => void
  updateChart: (chartId: string, updates: Partial<CrossplotConfig>) => void
  
  addDataset: (chartId: string, dataset: CrossplotDataset) => void
  removeDataset: (chartId: string, wellId: string) => void
  toggleDatasetVisibility: (chartId: string, wellId: string) => void
  
  fetchData: (chartId: string) => Promise<void>
}
```

fetchData is called automatically whenever datasets, x, y, or
color curve changes. Debounced 300ms to avoid thrashing.

---

### Tests

backend/tests/test_crossplot.py:

- test_single_well_returns_all_points (no downsampling)
- test_multi_well_returns_points_from_all_wells
- test_curve_resolved_by_exact_name
- test_curve_resolved_by_alias
- test_curve_resolved_by_pwls_property_name
- test_ambiguous_curve_returns_candidates
- test_null_quality_points_excluded
- test_color_curve_joined_at_matching_depths
- test_color_curve_null_depths_return_null_c
- test_mineral_lines_for_density_neutron
- test_mineral_lines_empty_for_other_axes
- test_multi_well_depth_filter
- test_curve_resolve_endpoint_searches_all_wells

---

### Done Condition

Run the app. Open Test project. Cmd+3 -> Analysis Workspace.

1. Drop well 15/9-19 into the Dataset Drop Zone
2. Type "bulk" in Y axis -> DEN appears via alias
3. Type "neutron" in X axis -> NEU appears
4. Crossplot renders all 29,754 points -- no spinner, no limit
5. Sandstone / Limestone / Dolomite mineral lines visible
6. NPHI axis reversed, RHOB axis inverted (matching log convention)
7. Color by Well selected by default
8. Hover a point -> tooltip with depth + values
9. Shift+drag -> box select highlights points
10. Drop a second well -> its points appear in different color
11. Toggle first well visibility -> its points hide instantly
12. Change color by GR, range 0-50 -> shaly points dimmed
13. All 13 backend tests pass

Show a screenshot of:
- Multi-well crossplot with mineral lines
- Tooltip on hover
- The Dataset Drop Zone with 2 wells loaded

---

## TASK-024 Addition -- Crossplot Filter System + Agent Interaction

Append this to the TASK-024 crossplot spec.
This defines the filter architecture, formation tops integration,
cluster filtering, curve expression filters, and agent interaction.

---

## Filter Architecture

### Core Concept: The Filter Stack

Every crossplot has a filter stack -- an ordered list of filter
predicates. Points that pass ALL active filters are shown at
full opacity. Points that fail ANY filter are dimmed to 10%
opacity (not hidden -- always visible as context).

This is a deliberate choice: hiding filtered points destroys
spatial understanding. Dimming them preserves the full data
cloud while highlighting the subset of interest.

```typescript
// Filter type definitions

type FilterOperator = '>' | '<' | '>=' | '<=' | '=' | '!=' | 'between' | 'in'
type FilterLogic = 'AND' | 'OR'

interface BaseFilter {
  filterId: string
  label: string           // human-readable: "Clean sands (GR < 50)"
  enabled: boolean
  logic: FilterLogic      // how this filter combines with previous
  inverted: boolean       // if true: show points that FAIL this filter
  color: string | null    // if set: passing points get this highlight color
                          // if null: use the chart's normal color scheme
}

interface DepthRangeFilter extends BaseFilter {
  type: 'depth_range'
  depthFrom: number
  depthTo: number
}

interface FormationFilter extends BaseFilter {
  type: 'formation'
  formationNames: string[]  // one or more formation names
  // Resolved at query time against formation_tops table
  // If formation_tops not loaded: shows warning but stays in stack
  // "Formation tops not loaded -- this filter has no effect yet"
}

interface ClusterFilter extends BaseFilter {
  type: 'cluster'
  curveId: string           // the cluster curve (integer values 0,1,2,3...)
  clusterIds: number[]      // which cluster IDs to include
  // Cluster curve can be ML-generated or manually created
  // Any curve with integer values and small range qualifies
}

interface CurveExpressionFilter extends BaseFilter {
  type: 'curve_expression'
  curveId: string           // which curve to evaluate
  curveName: string         // display name
  conditions: Array<{
    operator: FilterOperator
    value: number
    logic: FilterLogic      // AND/OR between conditions on same curve
  }>
  // Examples:
  // GR < 50
  // RHOB > 2.5 AND RHOB < 2.9
  // NPHI BETWEEN 0.1 AND 0.35
}

interface WellFilter extends BaseFilter {
  type: 'well'
  wellIds: string[]         // which wells to include/exclude
}

type CrossplotFilter =
  | DepthRangeFilter
  | FormationFilter
  | ClusterFilter
  | CurveExpressionFilter
  | WellFilter
```

---

### Filter Panel UI

Add a collapsible Filter Panel below the axis config,
above the crossplot canvas.

```
+-- Filters -----------------------------------------+  [+ Add Filter] [Clear All]
|                                                      |
|  +-------------------------------------------------+ |
|  | * AND  GR < 50 GAPI               [edit] [color] [x]  [invert] |
|  +-------------------------------------------------+ |
|  +-------------------------------------------------+ |
|  | * AND  RHOB 2.50 - 2.90 G/CC      [edit] [color] [x]  [invert] |
|  +-------------------------------------------------+ |
|  +-------------------------------------------------+ |
|  | o AND  Formation: Brent ! tops not loaded  [edit] [x]  [invert] |
|  +-------------------------------------------------+ |
|                                                      |
|  Showing 4,231 of 29,754 points pass all filters     |
+------------------------------------------------------+
```

Each filter row:
- Toggle dot (*=enabled, o=disabled)
- AND/OR badge (clickable -- toggles between AND/OR)
- Filter description (human-readable)
- [edit] -- expand inline editor
- [color] -- assign a highlight color to points passing this filter
- [x] -- remove
- [invert] -- invert (show points that FAIL instead)

"+ Add Filter" opens a filter type picker:
```
What do you want to filter by?

  Depth range
  Formation zone       <- always shown, shows warning if no tops loaded
  Cluster              <- shows available cluster curves if any
  Curve expression     <- most flexible -- any curve, any operator
  Well                 <- show/hide specific wells
  Ask the agent        <- natural language filter creation
```

---

### Filter Type: Curve Expression

The most powerful and frequently used filter type.
When user picks "Curve expression":

```
+-- Curve Expression Filter ---------------------------------------+
|                                                                  |
|  Curve  [search GR - Gamma Ray - GAPI          v]                 |
|                                                                  |
|  Condition 1:  [>= v]  [      ]  GAPI                             |
|  [+ AND]  [+ OR]                                                |
|  Condition 2:  [<= v]  [      ]  GAPI    [x]                      |
|                                                                  |
|  Preview: GR >= 0 AND GR <= 50                                   |
|                                                                  |
|  Highlight color: [#### #10B981 v]  (optional)                    |
|  Label: [Clean sands                    ]                         |
|                                                                  |
|  [Apply]                                                         |
+------------------------------------------------------------------+
```

Operators available:
- > greater than
- < less than
- >= greater than or equal
- <= less than or equal
- = equal to (useful for integer curves like cluster IDs)
- != not equal
- between [val1] and [val2]  (shorthand for >= AND <=)

Curve picker searches by name/alias same as axis selector.
Unit label updates automatically when curve selected.
Statistics shown below curve picker:
  "GR: min 8.2 / mean 67.4 / max 142.6 GAPI (this well)"

Multiple conditions on same curve are combined with AND/OR toggle.

---

### Filter Type: Formation Zone

Shown always. If formation_tops not loaded:
-> Filter row shows: ! "Formation tops not loaded for this project.
  Load a tops CSV to activate this filter."
-> Filter stays in stack, is non-destructive, just has no effect.
-> When tops are later loaded (TASK-025), filter activates automatically.

When tops are loaded:
```
+-- Formation Filter ----------------------------------------------+
|                                                                  |
|  Formations:                                                     |
|  [x] Brent      3,240 - 3,680 m                                  |
|  [x] Statfjord  3,680 - 3,920 m                                  |
|  [ ] Triassic   3,920 - 4,180 m                                  |
|  [ ] Permian    4,180 - 4,636 m                                  |
|                                                                  |
|  Each formation gets auto-assigned a color for highlighting      |
+------------------------------------------------------------------+
```

Each formation can get its own highlight color on the crossplot --
this overlays the formation membership visually on the scatter.

---

### Filter Type: Cluster

A cluster curve is any curve with:
- Integer values
- Small range (typically 0-10 unique values)
- Can be ML-generated (from Workflow Engine ML nodes) or
  manually created (user-defined integer curve)

When user picks Cluster filter:
```
+-- Cluster Filter -------------------------------------------------+
|                                                                  |
|  Cluster curve: [CLUSTER_RF v]  (Random Forest clusters)         |
|  Created: 2026-03-14 by workflow "ML Clustering Run 1"            |
|                                                                  |
|  Clusters found:                                                 |
|  #### 0  -- 8,234 points  (45.2%)  [rename: "Shale"]             |
|  #### 1  -- 4,892 points  (26.8%)  [rename: "Tight Sand"]        |
|  #### 2  -- 3,441 points  (18.9%)  [rename: "Pay Sand"]          |
|  #### 3  -- 1,187 points   (6.5%)  [rename: "Carbonate"]         |
|  #### 4  --   510 points   (2.8%)  [rename: "Unknown"]           |
|                                                                  |
|  [x] 0  [x] 1  [x] 2  [ ] 3  [ ] 4                               |
|                                                                  |
|  Each cluster color matches the ML node's cluster color          |
+------------------------------------------------------------------+
```

If no cluster curves exist for this well yet:
-> "No cluster curves found. Run a clustering workflow to create one,
   or create a manual integer curve in the Workflow Builder."
-> [Open Workflow Builder] shortcut button

---

### Backend: Filter Evaluation

Filters are evaluated server-side in DuckDB for performance.
The crossplot data endpoint receives the filter stack as JSON
and builds the WHERE clause dynamically.

Add to GET /crossplot/data:
- filters (optional) -- JSON array of filter objects

Backend builds SQL:

```python
def build_filter_sql(filters: list[dict], conn) -> tuple[str, list]:
    """
    Returns (sql_fragment, params) for the WHERE clause.
    Formation filters resolved to depth ranges via formation_tops table.
    Cluster filters joined to cluster curve_data.
    Curve expression filters joined to the relevant curve_data.
    """
    conditions = []
    params = []
    
    for f in filters:
        if not f.get('enabled', True):
            continue
            
        logic = f.get('logic', 'AND')
        
        if f['type'] == 'depth_range':
            conditions.append(
                (logic, f"cd_x.depth BETWEEN ? AND ?", 
                 [f['depthFrom'], f['depthTo']])
            )
            
        elif f['type'] == 'formation':
            # Resolve formation names to depth ranges
            # Returns multiple depth range conditions OR'd together
            ranges = get_formation_depth_ranges(conn, f['formationNames'])
            if ranges:
                formation_sql = " OR ".join(
                    [f"(cd_x.depth BETWEEN {r[0]} AND {r[1]})" for r in ranges]
                )
                conditions.append((logic, f"({formation_sql})", []))
                
        elif f['type'] == 'cluster':
            # Join to cluster curve -- requires an additional JOIN
            # Handled by adding to the FROM clause
            conditions.append(
                (logic, f"cluster_curve.value IN ({','.join(['?']*len(f['clusterIds']))})",
                 f['clusterIds'])
            )
            
        elif f['type'] == 'curve_expression':
            # Join to expression curve
            sub_conditions = []
            for cond in f['conditions']:
                op = cond['operator']
                val = cond['value']
                sub_conditions.append(
                    (cond['logic'], f"expr_curve_{f['filterId']}.value {op} ?", [val])
                )
            conditions.append((logic, build_sub_conditions(sub_conditions), []))
    
    return build_conditions(conditions)
```

Each point in the response now includes a `passes_filters` boolean
and a `matched_filters` list of filter IDs.

```json
{
  "depth": 3640.0,
  "x": 0.28,
  "y": 2.31,
  "c": 45.2,
  "passes_filters": true,
  "matched_filters": ["filter_001", "filter_002"]
}
```

Frontend uses passes_filters to set sprite alpha:
- passes_filters = true: alpha 1.0
- passes_filters = false: alpha 0.10

If a filter has a color assigned AND point passes that filter:
override sprite tint with that filter's color.
Multiple filter colors: last matching filter wins.

---

### Agent Interaction with the Crossplot

The Agent Bar (bottom of Well Canvas per D-153) is also
active in the Analysis Workspace.

The crossplot agent understands:

#### Natural Language -> Filter Stack

```
User: "show me only the clean sands"
Agent: Reads active curves. Finds GR on the crossplot.
       Proposes: Add filter -> GR < 50 GAPI
       Label: "Clean sands"
       Color: #10B981 (emerald)

+-----------------------------------------+
| Agent Proposal                          |
|                                         |
| Add filter: GR < 50 GAPI                |
| Label: "Clean sands"                    |
| Highlight color: #### #10B981           |
| Points passing: 8,241 of 29,754 (27.7%) |
|                                         |
| [Accept]  [Modify]  [Reject]            |
+-----------------------------------------+
```

```
User: "highlight the pay zone between 3500 and 3650m"
Agent: Proposes depth range filter 3500-3650m
       Label: "Pay zone"
       Color: #F59E0B (amber)

User: "remove all filters"
Agent: Proposes: Clear all filters (3 filters -> removed)
       [Accept] [Cancel]

User: "what's in cluster 2"
Agent: Reads cluster curve if present.
       "Cluster 2 contains 3,441 points (18.9% of data).
        Average values: GR=28.4, RHOB=2.21, NPHI=0.31.
        These look like porous sands -- low GR, low density,
        moderate neutron."
       Proposes: Add filter -> Cluster = 2, color #8B5CF6

User: "show me the Brent formation"
Agent: Checks if formation tops loaded.
       If yes: Proposes formation filter "Brent"
       If no: "Formation tops are not loaded for this project.
               Load a tops CSV file to filter by formation.
               Would you like me to open the import panel?"

User: "what are the porosity cutoffs for pay?"
Agent: Looks at RHOB/NPHI values for points with low GR.
       "Based on 8,241 clean sand points (GR < 50):
        Density porosity range: 0.12 - 0.28 V/V
        Neutron porosity range: 0.15 - 0.34 V/V
        Suggested pay cutoff: PHIT > 0.12 (density-neutron crossplot method)
        Would you like me to add this as a filter?"
```

#### Agent Reads the Crossplot

The agent has read access to:
- Current filter stack (all active filters)
- Point statistics per filter group
- Axis curve names and ranges
- Cluster assignments if present
- Formation zones if tops loaded

The agent does NOT have access to the raw point array --
it queries statistics via the backend, not the full dataset.

#### Agent Diagnostic Mode

```
User: "why are there points in the upper left corner?"
Agent: Identifies outlier region (high NPHI, low RHOB).
       Queries statistics for points in that region.
       "The upper-left cluster (NPHI > 0.35, RHOB < 2.1)
        contains 234 points. Their average GR is 89.2 GAPI
        suggesting these are shaly sands or coals.
        Depth range: 3,820 - 3,910 m.
        Would you like to isolate these with a filter?"

User: "do the resistivity values separate these two clusters?"
Agent: Adds RDEP as color curve temporarily.
       Reports: "Cluster 2 (pay sands) has average RDEP of
        28.4 OHMM vs 4.2 OHMM for Cluster 1 (wet sands).
        Good separation -- RDEP discriminates the two groups."
```

---

### Filter Persistence

Filters are saved as part of the CrossplotConfig in analysisStore.
When the chart is restored (project re-opened), filters are restored.
Formation filters that couldn't resolve (no tops loaded) silently
re-activate when tops are later loaded.

Filters can be named and saved as reusable filter presets:
Right-click filter row -> "Save as preset"
Preset name examples: "Clean sands", "Tight zone", "Pay criteria"
Presets appear in [+ Add Filter] picker under "Saved presets"

---

### New Backend Tests

Add to test_crossplot.py:

- test_depth_range_filter_dims_outside_points
- test_curve_expression_filter_single_condition
- test_curve_expression_filter_compound_and
- test_curve_expression_filter_compound_or
- test_formation_filter_returns_warning_if_no_tops
- test_formation_filter_resolves_to_depth_ranges_when_tops_exist
- test_cluster_filter_single_cluster
- test_cluster_filter_multiple_clusters
- test_filters_combined_and_logic
- test_filters_combined_or_logic
- test_inverted_filter_shows_failures
- test_passes_filters_field_in_response

---

### Updated Done Condition (adds to TASK-024)

14. Add curve filter GR < 50 -> 
    clean sand points highlighted, shaly points dimmed
15. Add compound filter RHOB > 2.1 AND RHOB < 2.65 ->
    two conditions evaluated together
16. Add formation filter "Brent" -> 
    shows "Formation tops not loaded" warning gracefully
17. Add cluster filter -> 
    shows "No cluster curves found" gracefully
18. Type "show me clean sands" in agent bar -> 
    agent proposes GR < 50 filter with Accept/Reject
19. Accept agent proposal -> filter appears in filter stack
20. All 12 new filter tests pass

Execute TASK-024 now. Work autonomously.
Only stop on unresolvable errors or ambiguous
petrophysics domain questions.
After completing, update HANDOFF.md and commit.
Then begin TASK-025.
