# ClastOS — Product Bible
***Version:** 0.8
**Date:** March 2026
**Status:** Living Document — Updated After Every Working Session

---

## Session Log

| Session | Date | Topics | Decisions |
|---|---|---|---|
| 001 | March 2026 | Vision, strategy, disruptors, go-to-market, first demo | D-001 to D-008 |
| 002 | March 2026 | Full data model — all 10 tables defined | D-009 to D-018 |
| 003 | March 2026 | Data loading — all 5 states, all error conditions | D-019 to D-029 |
| 004 | March 2026 | Layout engine — display, panel, track, layer, depth axis | D-030 to D-044 |
| 005 | March 2026 | UI design language — color, type, spacing, agent interface | D-045 to D-063 |
| 006 | March 2026 | Application architecture, first launch, build sequence | D-064 to D-078 |
| 007 | March 2026 | Expert review integration — 15 changes across all sections | D-079 to D-085 |
| 008 | March 2026 | Multi-user strategy — Option 3: foundation now, full impl Phase 2 | D-086 to D-092 |
| 009 | March 2026 | Project renamed to ClastOS | D-093 |

---

## Part 1: Vision & Strategy

### 1.1 The Core Philosophy
This is not a petrophysics tool. It is a **petrophysics operating system** — a platform
where the built-in workflows are the default layer, and everything else can be extended,
automated, and augmented by AI. The incumbents (Techlog, IP, Petrel) are prisoners of
their own legacy. Built for deterministic workflows, mouse-click geology, single-user
desktop sessions.

### 1.2 The Founding Insight
Asking the petrophysics community what they want produces incremental improvements — a
more comfortable saddle. Instead we study industries that already lived through the same
disruption and extract the philosophy of how users' mental models break and reform around
a new tool.

### 1.3 UI Principles Stolen From Disruptors

| Principle | Source | Application |
|---|---|---|
| Canvas is always the hero | Figma | Log display gets maximum screen real estate always |
| Real-time feedback on everything | Figma | No apply buttons. Changes render instantly |
| Every action is traceable | Figma | Full audit trail built into every interaction |
| AI lives inside the work | Cursor | Agent operates within log display context |
| Show reasoning before acting | Cursor | Agent explains before doing |
| Accept / Reject / Modify | Cursor | Every AI output is a proposal, never an imposition |
| Speed is a feature | Linear | Every interaction targets sub-100ms response |
| Command palette as primary navigation | Linear | One shortcut accesses every function |
| Opinionated defaults with escape hatches | Linear | Smart choices that never trap the user |
| Document and tool are the same thing | Notion | Interpretation and documentation in one place |
| Professional depth visible immediately | DaVinci Resolve | Interface signals competence before first use |
| Free tier that is fully professional | DaVinci Resolve | Open source version is a complete product |

### 1.4 Go-To-Market Strategy
- Core platform fully open source (MIT or Apache 2 license)
- Enterprise layer monetized: SSO/LDAP, audit compliance, private plugin registry,
  scheduled legacy sync, priority support, project snapshot archiving,
  ClastOS Server (PostgreSQL backend for true concurrent access)
- Build in public: technical decisions documented, SPWLA presence, LinkedIn
- Five design partners secured before first public release
- **Momentum by example:** demos of working features create pull

### 1.5 First Public Demo
Agentic Log Depth Matching using DTW + Reinforcement Learning. Prototype exists.
Establishes: AI-native interaction model, Reasoning Ghost visual,
accept/reject/modify philosophy, credibility that this was built by someone
who has done the job.

---

## Part 2: Architecture

### 2.1 The Fundamental Unit
The Project — a self-contained folder on the local or network filesystem.

```
/Project_Name/
    project.duckdb          <- hot cache (regenerable from vault)
    project.lock            <- multi-user lock file (created on open, deleted on close)
    /vault/                 <- immutable source of truth
    /metadata/              <- plain JSON, human-readable
    /audit/                 <- append-only change history
    /exports/
    /reports/
    /plugins/
```

### 2.2 Three-Layer Architecture

**Layer 1 — The Vault (Immutable Raw Files)**
- Every loaded file stored byte-for-byte identical to original
- Written once, never modified, never deleted by the software
- Every file receives SHA-256 checksum on arrival, verified on every load
- The source of truth. Software can regenerate all of Layer 2 and 3 from Vault alone.

**Layer 2 — The Analytical Engine (DuckDB)**
- Single file: project.duckdb. No server. No service. No installation.
- Handles 100M+ rows with millisecond query performance
- Standard SQL. Acts as a hot cache — not the source of truth.
- If deleted or corrupted, auto re-hydrates by crawling /vault/ and /metadata/ (D-079)
- curve_data sorted by (curve_id, depth) — enforced, not assumed
- Data mirrored as Parquet files — readable by any tool forever

**Layer 3 — The Metadata Catalog (Plain JSON)**
- Readable by any text editor
- Project settings, well metadata, display templates, workflow definitions,
  human-readable audit log

### 2.3 Multi-User Model — Option 3

**What is built in Phase 1 (foundation):**
- File lock system (project.lock)
- Users table with four roles
- project_sessions table with heartbeat
- OS username authentication for simple deployments

**What is built in Phase 2 (full implementation):**
- Presence indicators in UI
- Role-based UI permissions enforced
- Soft locks on objects being actively edited
- Conflict resolution dialog
- SSO / LDAP integration (enterprise)

**What is deferred to enterprise tier:**
- ClastOS Server — PostgreSQL backend for true concurrent write access
  (Level 3 multi-user). Separate product SKU.

#### The Four Multi-User Levels
```
Level 1 — Shared Read Access       multiple users view the same project
Level 2 — Sequential Write Access  one user edits at a time, others wait
Level 3 — Concurrent Write Access  multiple users edit simultaneously
Level 4 — Real-Time Collaboration  users see each other live (Figma model)
```
**Target for Phase 1 and 2: Level 2.**
**Level 3+: ClastOS Server (enterprise, future).**

#### The File Lock System (D-086)
When a user opens a project in write mode, project.lock is created:

```json
{
  "user_id": "uuid",
  "username": "maria.garcia",
  "machine_name": "PETRO-WS-04",
  "opened_at": "2026-03-15T09:32:00Z",
  "last_heartbeat": "2026-03-15T09:47:00Z"
}
```

- Heartbeat updates every 60 seconds while project is open
- Any other user opening the project sees the lock and is offered read-only mode
- Stale lock: if last_heartbeat > 5 minutes old, lock is considered stale
  (machine crashed) and another user may take ownership (D-087)
- Lock file deleted cleanly on project close

#### Conflict Resolution
In the rare case two users write simultaneously, the system catches the error
and presents a designed conflict resolution dialog — never silent, always
user-decided. Follows the accept/reject/modify philosophy.

### 2.4 Legacy Connection Model
- Supported: Oracle, Sybase, PostgreSQL on UNIX
- Read-only only — software never writes back
- Pipeline: Legacy System -> Import Bridge -> Vault -> DuckDB
- Enterprise: scheduled sync connector, project snapshot archiving

### 2.5 Security Philosophy
The software never executes anything it did not explicitly build.

| Principle | Implementation |
|---|---|
| Plugin isolation | Separate process. Crashed plugin cannot crash app. |
| Plugin data access | Read-only vault. Write to DuckDB via API only. |
| Plugin UI injection | Designated zones only. Cannot touch toolbar, side panel, agent bar. |
| Workflow JSON | Validated against strict schema. No arbitrary code execution. |
| Network | No outbound calls by default. Cloud AI is opt-in in Settings. |
| Multi-user | File lock system. Conflict resolution always shown to user. Never silent. |

### 2.6 Locked Architecture Decisions

| # | Decision |
|---|---|
| D-001 | Fundamental unit is the Project as a folder |
| D-002 | Raw files in immutable Vault with SHA-256 checksums |
| D-003 | Analytical engine is DuckDB (single embedded file, no server) |
| D-004 | Configuration and metadata as plain JSON files |
| D-005 | All depth values stored internally in meters always |
| D-006 | Curve processing creates new versioned curves — originals never overwritten |
| D-007 | Legacy connections are read-only import bridges only |
| D-008 | Entire project portable by folder copy, no export step needed |
| D-079 | DuckDB is hot cache. Parquet is recovery layer. Auto re-hydrates if deleted. |
| D-083 | Plugin contract: read-only vault, API-only DuckDB writes, isolated process |
| D-084 | Multi-user detection: warn and offer read-only when project already open |
| D-086 | File lock system: project.lock with username, machine, timestamp, heartbeat |
| D-087 | Stale lock: heartbeat > 5 minutes = stale, another user may take ownership |
| D-092 | ClastOS Server (PostgreSQL, true concurrent writes) deferred to enterprise tier |
| D-093 | Project name is ClastOS — from "clast" (rock fragment, building block of sedimentary geology) + OS (operating system) |

### 2.7 Enterprise Objection Responses

| Objection | Answer |
|---|---|
| Our data cannot leave our servers | Project folder lives on their server |
| We need an audit trail | Every change logged permanently in plain text |
| What if the software is discontinued? | DuckDB, Parquet, Vault readable by standard tools forever |
| Can it handle 3,000 wells? | DuckDB handles this at speeds that will surprise you |
| How do we know data hasn't been corrupted? | SHA-256 checksum verified on every load |
| Can we connect to Sybase? | Read-only import bridge, IT only needs a read port |
| What about regulatory snapshots? | Project snapshot archives entire folder to timestamped zip |
| Can multiple people work on the same project? | Level 2 via file lock. ClastOS Server for concurrent access. |

---

## Part 3: Data Model

### 3.1 The Six Core Objects
```
Project -> Well -> Dataset -> Curve -> Formation Top -> Workflow
```

### 3.2 Table Definitions

---

#### `users` (NEW — D-088)
| Field | Type | Req | Notes |
|---|---|---|---|
| user_id | TEXT | YES | UUID |
| username | TEXT | YES | e.g. "maria.garcia" |
| machine_name | TEXT | YES | Hostname for lock detection |
| role | TEXT | YES | admin / interpreter / reviewer / viewer |
| created_date | TIMESTAMP | YES | |
| last_active | TIMESTAMP | YES | Updated on every session |
| is_active | BOOLEAN | YES | |

**Role permissions:**

| Role | Load Data | Process | Interpret | Delete | Manage Users |
|---|---|---|---|---|---|
| Admin | YES | YES | YES | YES | YES |
| Interpreter | YES | YES | YES | NO | NO |
| Reviewer | NO | NO | YES | NO | NO |
| Viewer | NO | NO | NO | NO | NO |

---

#### `project_sessions` (NEW — D-089)
| Field | Type | Req | Notes |
|---|---|---|---|
| session_id | TEXT | YES | UUID |
| user_id | TEXT | YES | FK -> users |
| opened_at | TIMESTAMP | YES | |
| last_heartbeat | TIMESTAMP | YES | Updated every 60 seconds |
| closed_at | TIMESTAMP | NO | Null if still open |
| mode | TEXT | YES | read_write / read_only |
| machine_name | TEXT | YES | |

---

#### `projects`
| Field | Type | Req | Notes |
|---|---|---|---|
| project_id | TEXT | YES | UUID |
| project_name | TEXT | YES | |
| created_date | TIMESTAMP | YES | |
| last_modified | TIMESTAMP | YES | |
| coordinate_system | TEXT | YES | EPSG code |
| depth_reference | TEXT | YES | KB/GL/DF/MSL |
| depth_unit_display | TEXT | YES | meters or feet — display only |
| created_by | TEXT | YES | FK -> users |
| software_version | TEXT | YES | |
| notes | TEXT | NO | |

---

#### `wells`
| Field | Type | Req | Notes |
|---|---|---|---|
| well_id | TEXT | YES | UUID |
| project_id | TEXT | YES | FK -> projects |
| well_name | TEXT | YES | |
| uwi | TEXT | NO | Optional — not universal |
| operator | TEXT | NO | |
| country | TEXT | NO | |
| basin | TEXT | NO | |
| field | TEXT | NO | |
| platform | TEXT | NO | Offshore |
| license_block | TEXT | NO | |
| surface_x | REAL | NO | Project coordinate system |
| surface_y | REAL | NO | Project coordinate system |
| surface_latitude | REAL | NO | Decimal degrees always |
| surface_longitude | REAL | NO | Decimal degrees always |
| kb_elevation | REAL | NO | Meters |
| gl_elevation | REAL | NO | Meters |
| water_depth | REAL | NO | Meters, offshore |
| total_depth | REAL | NO | MD, meters |
| total_depth_tvd | REAL | NO | TVD, meters |
| well_type | TEXT | NO | exploration/appraisal/development/injector |
| status | TEXT | NO | active/abandoned/plugged/suspended |
| spud_date | DATE | NO | |
| completion_date | DATE | NO | |
| rig_name | TEXT | NO | |
| date_loaded | TIMESTAMP | YES | |
| loaded_by | TEXT | YES | FK -> users |
| notes | TEXT | NO | |
| is_active | BOOLEAN | YES | Soft delete — never hard delete |

---

#### `datasets`
| Field | Type | Req | Notes |
|---|---|---|---|
| dataset_id | TEXT | YES | UUID |
| well_id | TEXT | YES | FK -> wells |
| dataset_name | TEXT | YES | e.g. "Run 1 - Triple Combo" |
| dataset_type | TEXT | YES | raw_log/processed/interpreted/synthetic/core/dst |
| service_company | TEXT | NO | |
| run_number | INTEGER | NO | |
| logging_date | DATE | NO | |
| depth_from | REAL | NO | Meters |
| depth_to | REAL | NO | Meters |
| depth_type | TEXT | YES | MD or TVD |
| source_file_id | TEXT | NO | FK -> vault_files |
| date_loaded | TIMESTAMP | YES | |
| loaded_by | TEXT | YES | FK -> users |
| notes | TEXT | NO | |
| is_active | BOOLEAN | YES | |

---

#### `curves`
| Field | Type | Req | Notes |
|---|---|---|---|
| curve_id | TEXT | YES | UUID |
| dataset_id | TEXT | YES | FK -> datasets |
| well_id | TEXT | YES | FK -> wells (denormalized for speed) |
| curve_name | TEXT | YES | Standardized mnemonic e.g. GR, RHOB, NPHI |
| curve_name_original | TEXT | NO | As read from file |
| curve_type | TEXT | YES | raw/processed/interpreted/synthetic/qc |
| unit_original | TEXT | NO | As read from file |
| unit | TEXT | YES | Standardized unit after loading |
| unit_conversion_applied | BOOLEAN | YES | Was a unit conversion performed on load? |
| unit_conversion_note | TEXT | NO | e.g. "feet to meters x 0.3048" |
| depth_type | TEXT | YES | MD or TVD |
| depth_from | REAL | YES | Meters |
| depth_to | REAL | YES | Meters |
| sample_rate | REAL | NO | Meters per sample |
| null_value | REAL | NO | Original null e.g. -9999 |
| point_count | INTEGER | YES | |
| min_value | REAL | NO | Computed on load |
| max_value | REAL | NO | Computed on load |
| mean_value | REAL | NO | Computed on load |
| version_number | INTEGER | YES | Starts at 1 |
| parent_curve_id | TEXT | NO | FK -> curves (provenance) |
| processing_note | TEXT | NO | What was done |
| date_loaded | TIMESTAMP | YES | |
| loaded_by | TEXT | YES | FK -> users |
| is_active | BOOLEAN | YES | |

---

#### `curve_data`
| Field | Type | Req | Notes |
|---|---|---|---|
| curve_id | TEXT | YES | FK -> curves |
| depth | REAL | YES | Meters always |
| value | REAL | YES | The measurement |
| quality_flag | INTEGER | YES | 0=good 1=suspect 2=bad 3=missing 4=interpolated |

**Composite PK:** (curve_id, depth)
**Storage order:** clustered by (curve_id, depth) — enforced, not assumed.

---

#### `aliases` (NEW — D-081)
Maps non-standard curve names to standard mnemonics.
Used by loading engine during ANALYZED state to auto-propose identities.

| Field | Type | Req | Notes |
|---|---|---|---|
| alias_id | TEXT | YES | UUID |
| original_name | TEXT | YES | As found in file e.g. "GR_EDTC", "GAMMA" |
| standard_mnemonic | TEXT | YES | e.g. "GR" |
| confidence | TEXT | YES | high / medium / low |
| source | TEXT | YES | builtin / user_defined / community |
| added_by | TEXT | NO | FK -> users if user_defined |
| added_date | TIMESTAMP | NO | |
| notes | TEXT | NO | |

---

#### `deviation_surveys`
| Field | Type | Req | Notes |
|---|---|---|---|
| survey_id | TEXT | YES | UUID |
| well_id | TEXT | YES | FK -> wells |
| survey_name | TEXT | YES | |
| survey_type | TEXT | YES | MWD/gyro/magnetic/assumed_vertical |
| survey_date | DATE | NO | |
| is_primary | BOOLEAN | YES | One active per well |
| source_file_id | TEXT | NO | FK -> vault_files |

#### `deviation_survey_data`
| Field | Type | Req | Notes |
|---|---|---|---|
| survey_id | TEXT | YES | FK -> deviation_surveys |
| md | REAL | YES | Meters |
| inclination | REAL | YES | Degrees |
| azimuth | REAL | YES | Degrees true north |
| tvd | REAL | YES | Computed, meters |
| northing | REAL | YES | Project coordinate system |
| easting | REAL | YES | Project coordinate system |

---

#### `formation_tops`
| Field | Type | Req | Notes |
|---|---|---|---|
| top_id | TEXT | YES | UUID |
| well_id | TEXT | YES | FK -> wells |
| formation_name | TEXT | YES | |
| top_depth_md | REAL | YES | Meters |
| top_depth_tvd | REAL | NO | |
| base_depth_md | REAL | NO | |
| base_depth_tvd | REAL | NO | |
| group_name | TEXT | NO | |
| age | TEXT | NO | |
| lithology | TEXT | NO | |
| interpreter | TEXT | YES | FK -> users |
| interpretation_date | DATE | YES | |
| confidence | TEXT | NO | high/medium/low |
| method | TEXT | NO | log_correlation/seismic_tie/biostratigraphy |
| notes | TEXT | NO | |
| version_number | INTEGER | YES | Versioned, never deleted |
| is_active | BOOLEAN | YES | |

---

#### `vault_files`
| Field | Type | Req | Notes |
|---|---|---|---|
| file_id | TEXT | YES | UUID |
| well_id | TEXT | NO | Nullable |
| file_name | TEXT | YES | |
| file_path | TEXT | YES | Relative path within vault |
| file_type | TEXT | YES | las/dlis/ascii/excel/pdf/witsml/other |
| file_size_bytes | INTEGER | YES | |
| checksum_sha256 | TEXT | YES | |
| date_loaded | TIMESTAMP | YES | |
| loaded_by | TEXT | YES | FK -> users |
| source_system | TEXT | NO | legacy_oracle/manual_upload/witsml_feed |
| is_verified | BOOLEAN | YES | |
| last_verified | TIMESTAMP | YES | |
| notes | TEXT | NO | |

---

#### `audit_log` — append only, nothing ever updated or deleted
| Field | Type | Req | Notes |
|---|---|---|---|
| log_id | TEXT | YES | UUID |
| timestamp | TIMESTAMP | YES | |
| user_id | TEXT | YES | FK -> users |
| username | TEXT | YES | Snapshot at time of action (denormalized) |
| action_type | TEXT | YES | load/process/edit/export/workflow_run |
| object_type | TEXT | YES | well/curve/top/dataset/workflow |
| object_id | TEXT | YES | UUID of affected object |
| object_name | TEXT | YES | Human-readable at time of action |
| description | TEXT | YES | Plain English |
| parameters | TEXT | NO | JSON |
| before_value | TEXT | NO | JSON snapshot |
| after_value | TEXT | NO | JSON snapshot |
| workflow_id | TEXT | NO | |
| agent_action | BOOLEAN | YES | AI or human |
| agent_confidence | REAL | NO | 0.0-1.0 when agent_action = true |

---

#### `workflows`
| Field | Type | Req | Notes |
|---|---|---|---|
| workflow_id | TEXT | YES | UUID |
| project_id | TEXT | YES | FK -> projects |
| workflow_name | TEXT | YES | |
| description | TEXT | NO | |
| created_by | TEXT | YES | FK -> users |
| created_date | TIMESTAMP | YES | |
| last_modified | TIMESTAMP | YES | |
| is_template | BOOLEAN | YES | |
| definition | TEXT | YES | JSON computation graph — validated before execution |
| version_number | INTEGER | YES | |

#### `workflow_runs`
| Field | Type | Req | Notes |
|---|---|---|---|
| run_id | TEXT | YES | UUID |
| workflow_id | TEXT | YES | FK -> workflows |
| well_id | TEXT | YES | FK -> wells |
| run_by | TEXT | YES | FK -> users |
| run_date | TIMESTAMP | YES | |
| status | TEXT | YES | running/completed/failed/cancelled |
| parameters_used | TEXT | YES | JSON snapshot at run time |
| output_curve_ids | TEXT | NO | JSON array |
| duration_seconds | REAL | NO | |
| error_message | TEXT | NO | |

---

### 3.3 Object Relationships

```
users (referenced across all tables via loaded_by, created_by, interpreter)
projects
    └── wells
            ├── vault_files
            ├── deviation_surveys
            │       └── deviation_survey_data
            ├── datasets
            │       └── curves
            │               └── curve_data
            ├── formation_tops
            └── audit_log

aliases (project-level lookup table)
project_sessions (tracks who has what open and when)
workflows (project-level)
    └── workflow_runs (well-level)
```

### 3.4 Locked Data Model Decisions

| # | Decision |
|---|---|
| D-009 | Six core objects: Project, Well, Dataset, Curve, Formation Top, Workflow |
| D-010 | Datasets sit between Wells and Curves — curves never attach directly to wells |
| D-011 | Curve versioning uses parent_curve_id chain — full provenance traceable |
| D-012 | Curve data: (curve_id, depth, value, quality_flag) — four columns only |
| D-013 | Quality flags: 0=good 1=suspect 2=bad 3=missing 4=interpolated |
| D-014 | Deviation surveys have is_primary flag — one active per well |
| D-015 | Audit log is append-only — nothing ever updated or deleted |
| D-016 | Every AI action flagged with agent_action=true and agent_confidence |
| D-017 | Workflows separated into definition (recipe) and runs (executions) |
| D-018 | well_id denormalized onto curves table for query performance |
| D-081 | Aliases table maps non-standard curve names to standard mnemonics |
| D-088 | Users table with four roles: admin/interpreter/reviewer/viewer |
| D-089 | project_sessions table with 60-second heartbeat |
| D-090 | Authentication: OS username for simple deployments, SSO for enterprise |

---

## Part 4: Data Loading

### 4.1 Philosophy
**Load anything. Break on nothing. Explain everything.**

Every decision filtered through: does this make the user feel in control or anxious?

### 4.2 The Five States
```
RECEIVED -> ANALYZED -> CONFIRMED -> COMMITTED -> INDEXED
```

**RECEIVED** — Files dropped via drag and drop. Loading panel slides up from canvas
bottom. Files shown as cards with real-time progress. Background: file copied to
Vault, checksum computed, format detected by content not extension.

**ANALYZED** — One card per file. Everything found shown: well name, curves, depth
range, sample rate, null value. Aliases table consulted to auto-propose standard
mnemonics for non-standard curve names. Every ambiguity is an attention item with
plain-English explanation + proposed fix + user choice. Duplicate detection here.
AI proposes column identities for unknown ASCII/CSV with confidence level.

**CONFIRMED** — Plain English summary of every action about to happen and not happen.
Two buttons only: Load Now / Cancel. Nothing written to database until this step.

**COMMITTED** — Real per-file progress. Background thread — user never blocked.

**INDEXED** — Success summary. Missing metadata surfaced once as gentle reminder.
Auto-dismisses in 5 seconds if no warnings.

### 4.3 Format Priority

| Priority | Format | Notes |
|---|---|---|
| 1 | LAS 1.2 and 2.0 | Majority of existing data |
| 2 | LAS 3.0 | |
| 3 | ASCII/CSV | AI-assisted column detection |
| 4 | DLIS | Hardest, unavoidable in serious projects |
| 5 | Excel | Core data, fluid properties, DST |
| 6 | WITSML | Real-time drilling feeds |
| 7 | PDF log images | Long-term — not day one |

### 4.4 Error Responses

| Error | Response |
|---|---|
| Corrupt / unreadable | Plain explanation + saved to vault |
| Password protected | Request password or unprotected version |
| Empty file | Explanation + saved for reference |
| Duplicate well | Structured choice flow |
| Disk full | Space needed vs available + options |
| Already loaded (same checksum) | Offer to load as new version |
| Unknown format | Send to support or load as raw text |
| DLIS multiple logical files | Show all, let user choose |

### 4.5 Locked Loading Decisions

| # | Decision |
|---|---|
| D-019 | Five states: Received -> Analyzed -> Confirmed -> Committed -> Indexed |
| D-020 | Format detection by file content, not extension |
| D-021 | Loading panel is part of canvas — not a popup or new window |
| D-022 | Nothing written to database until user confirms in State 3 |
| D-023 | All files written to Vault before any database operation |
| D-024 | Loading runs on background thread — user never blocked |
| D-025 | Duplicate detection in State 2 before any data is committed |
| D-026 | Batch fix available for bulk loads |
| D-027 | Every error has a plain-English response — no codes, no crashes |
| D-028 | DLIS multi-logical-file selection before load |
| D-029 | Missing metadata flagged once at completion — never nagged |

---

## Part 5: Layout Engine

### 5.1 The Mental Model
A log display is not a chart. It is a **depth-indexed viewport** — a window into the
earth where depth is the constant dimension and everything else is layered on top.
The user is not reading a graph. They are looking down a borehole.

### 5.2 The Hierarchy
```
Display -> Panel -> Track -> Layer -> Element
```

### 5.3 The Display
- Top: thin global toolbar — project name, well selector, depth range, command
  palette trigger. Four items only. Never grows.
- Middle: panels (90%+ of screen)
- Bottom: thin status bar — cursor depth, zoom level, well count, agent activity,
  active users (Phase 2)

### 5.4 The Panel
Header: well name, depth type toggle (MD/TVD), depth range, three icons only —
close (x), settings (=), add track (+).
Footer (hover only): depth minimap. Drag handle to jump to any depth.
Resizing: drag vertical divider. Live reflow, no redraw delay.
Maximum panels: six simultaneously.

### 5.5 Track Types

| Type | Purpose |
|---|---|
| Curve | Standard — one or more curves vs linear or log scale |
| Fill | Area fills: neutron-density crossover, pay flag, lithology, zones |
| Depth | Singular per panel, always leftmost, cannot be deleted or moved |
| Image | Borehole images, core photos, bitmap data at depth |
| Data | Discrete data: core points, fluid samples, DST, perforations |
| Annotation | Freeform drawing and text — all saved with timestamp and user |

### 5.6 Track Header
Shows always: curve name, unit, scale min/max, live reading at cursor depth.
Right-click -> configuration panel (slides in, stays attached, not a dialog).

### 5.7 Layer Types

| Type | Description |
|---|---|
| Curve | Line vs track scale. Color, width, style, scale type, clipping |
| Fill | Area fill between curves. Color, opacity, pattern, condition |
| Uncertainty | P10/P90 envelope — first-class layer type |
| Annotation | Text, arrows, markers, zone brackets — depth-anchored |
| Symbol | Discrete symbols at depth |
| Image | Continuous image strip — zooms with depth axis |

Layer stacking default: image -> fill -> curve -> uncertainty -> annotation.

### 5.8 The Depth Axis
- Singular and shared — all tracks in panel share one axis
- Zoom: scroll wheel, smooth, centered on cursor
- Scroll: drag, arrow keys, Page Up/Down, Home/End, minimap click
- Multi-panel sync: toggle in panel header
- Formation alignment: align panels by geology not depth — two clicks

### 5.9 Scale System
- Auto: min/max of visible range, updates as user scrolls
- Manual: user-typed, fixed
- Logarithmic: one-click toggle, auto-applied to resistivity by default
- Wrap vs clip: user choice per track
- Cross-panel sync: right-click -> "Sync scale to all panels"

### 5.10 Full Interaction Model

**Mouse**

| Gesture | Effect |
|---|---|
| Scroll wheel | Zoom in/out centered on cursor |
| Click + drag (canvas) | Scroll |
| Click + drag (track header) | Reorder track |
| Click + drag (track divider) | Resize track |
| Click + drag (panel divider) | Resize panel |
| Click (depth track) | Set depth marker |
| Double-click (track header) | Open configuration |
| Right-click (track header) | Context menu |
| Right-click (canvas) | Annotation menu |
| Drag from well panel | Add curve as new track |
| Drag track off panel | Remove track |

**Keyboard**

| Key | Effect |
|---|---|
| Space | Toggle zoom / scroll mode |
| Arrow Up/Down | Scroll increment |
| Page Up/Down | Scroll one panel height |
| Home / End | Top / bottom of well |
| + / - | Zoom in / out |
| Ctrl+Z | Undo display change |
| Ctrl+S | Save as template |
| Ctrl+E | Export view |
| / or Cmd+K | Command palette |
| F | Toggle formation tops |
| A | Toggle annotations |
| U | Toggle uncertainty bands |
| G | Toggle grid lines |

**Touch**

| Gesture | Effect |
|---|---|
| Two-finger pinch | Zoom |
| One-finger drag | Scroll |
| Long press | Right-click equivalent |
| Double tap | Open track configuration |

### 5.11 Display Templates
Stores: tracks, curves, scales, fills, colors, widths, layout.
Does not store: well or depth range.
Lives in: /metadata/templates/ as JSON. Shareable by file copy.

### 5.12 Formation Tops Display
- Toggle: F key
- Drag line -> accept/reject prompt — never commits silently
- Multi-well: all tops shown when panels synchronized
- Formation alignment: aligns panels by chosen formation in two clicks

### 5.13 Export
Formats: PDF (vector), SVG (vector), PNG/TIFF (raster), PowerPoint slide
Depth range: viewport, full well, custom, by formation, highlighted zone
Default: print-ready — well name, scale, headers, date, interpreter name

### 5.14 Locked Layout Engine Decisions

| # | Decision |
|---|---|
| D-030 | Layout hierarchy: Display -> Panel -> Track -> Layer -> Element |
| D-031 | Global toolbar: four items only — no growth |
| D-032 | Maximum six panels simultaneously |
| D-033 | Six track types: Curve, Fill, Depth, Image, Data, Annotation |
| D-034 | Depth track: singular, leftmost, cannot be deleted or moved |
| D-035 | Track header shows live reading at cursor depth always |
| D-036 | Primary curve-add method is drag from well panel |
| D-037 | Depth axis singular and shared per panel |
| D-038 | Formation alignment as alternative to depth sync |
| D-039 | Scale sync across panels in one gesture |
| D-040 | Display configs saveable as shareable JSON templates |
| D-041 | Formation top drag -> accept/reject prompt, never silent commit |
| D-042 | Export produces vector output by default |
| D-043 | Export default is print-ready without editing |
| D-044 | Uncertainty bands are first-class layer type |

---

## Part 6: UI Design Language

### 6.1 The Emotional Target
**Authoritative.** The feeling of a well-engineered instrument panel or a beautifully
produced geological atlas. The software makes the user feel competent the moment they
open it.

### 6.2 Color System

#### Dark Theme — Primary and Default

```
Background:
  Base:          #0F1117   deepest background, app frame
  Surface:       #161B22   panels, sidebars, containers
  Elevated:      #1E2530   cards, dropdowns, tooltips
  Border:        #2D3748   all dividing lines
  Subtle:        #374151   hover states

Text:
  Primary:       #F0F4F8
  Secondary:     #94A3B8
  Disabled:      #4A5568

Interactive:
  Accent:        #3B82F6   primary action
  Accent hover:  #2563EB
  Success:       #10B981
  Warning:       #F59E0B
  Error:         #EF4444
  Agent:         #8B5CF6   ALL AI output — non-negotiable
```

#### Light Theme — Secondary
Agent purple survives both themes unchanged. Non-negotiable.

#### Default Curve Colors
```
GR:    #22C55E   RHOB:  #EF4444   NPHI:  #3B82F6
RT:    #F59E0B   DT:    #A855F7   CALI:  #6B7280
SP:    #EC4899   PE:    #14B8A6
```
N-D crossover fill: #FCD34D at 40% opacity.

#### Lithology Colors (CGI/USGS standard)
```
Sandstone:  #F59E0B   Shale:     #6B7280
Limestone:  #3B82F6   Dolomite:  #8B5CF6
Coal:       #111827   Anhydrite: #F9A8D4
Salt:       #F0F4F8   Basement:  #7C3AED
```

#### Quality Flag Overlays
```
Suspect (1): #F59E0B 20%   Bad (2): #EF4444 30%
Missing (3): dashed line   Interpolated (4): #8B5CF6 20%
```

### 6.3 Typography
- **Inter** — all interface text. Tabular numerals. Open source. Variable font.
- **JetBrains Mono** — all data values. Open source.
- Rule: proportional = interface, monospace = data. Always.
- Command palette results: label in Inter, data value in JetBrains Mono. (D-082)

#### Type Scale
```
Display:     32px / 40px  Inter 600
Heading 1:   24px / 32px  Inter 600
Heading 2:   18px / 28px  Inter 600
Heading 3:   14px / 20px  Inter 600
Body:        14px / 20px  Inter 400
Small:       12px / 16px  Inter 400
Micro:       11px / 14px  Inter 400
Data:        13px / 18px  JetBrains Mono 400
Data Small:  11px / 14px  JetBrains Mono 400
```

### 6.4 Spacing — 4px Grid
All spacing values are multiples of 4px: 4 / 8 / 12 / 16 / 24 / 32 / 48px.

### 6.5 Density Modes
Three modes: Default / Compact / Expanded.
Affects chrome only — never the log display canvas.

### 6.6 The Command Palette
- Trigger: / or Cmd+K from anywhere. Opens in under 50ms. No transition.
- Fuzzy matching: "nph" finds "NPHI", "top cret" finds "Top Cretaceous"
- Recent items shown immediately on open
- Mixed typography: system labels in Inter, data values in JetBrains Mono
- Multi-step commands prompt inline — never open a new dialog

### 6.7 The Agent Interface

#### The Reasoning Ghost (D-080)
When the agent proposes a change to log data:
- **Original curve:** stays fixed, dimmed to 40% opacity
- **Proposed curve:** rendered in agent purple (#8B5CF6) at full opacity
- **Reasoning badge:** small badge at point of change, hover shows evidence:
  "Matched GR peak at 2,450m — DTW cost 0.06 — confidence 0.94"
- Accept/reject/modify controls attach directly to the proposed change on display
- User sees before, after, and reason simultaneously without opening anything

#### The Agent Bar
Persistent at bottom of every panel. Collapsed by default.
Expands upward on use. Never a new window. Always in context.
Agent output always prefixed with dot in agent purple.
Every response ends with specific executable suggested actions.

#### Agent Confidence
```
Three dots full   = High — agent is certain
Two dots one empty = Medium — worth reviewing
One dot two empty  = Low — treat as hypothesis
```
Never a percentage.

### 6.8 The Side Panel
Five tabs: W (Wells) · C (Curves) · T (Templates) · F (Formations) · H (History)
Default: collapsed to icons. Expands on hover or click.

### 6.9 Multi-User UI Elements (Phase 2)
- **Presence in status bar:** small colored avatars showing who else has project open
- **Presence on well cards:** colored dot when another user has that well open
- **Soft locks:** indicator on objects being actively edited by another user
- **Role-based hiding:** viewer sees display in read-only mode with clear explanation

### 6.10 Visual Identity

| Detail | Specification |
|---|---|
| Border radius | 6px on all components |
| Shadows | Elevation only: 0 4px 24px rgba(0,0,0,0.4). No decorative shadows. |
| Transitions | 120ms ease-out. Command palette: instant, no transition. |
| Icons | Lucide — one family, outlined, 24x24px. No mixing. |
| Loading states | Skeleton screens — not spinners |
| Empty states | Line art + one sentence + one action |

### 6.11 Locked UI Decisions

| # | Decision |
|---|---|
| D-045 | Emotional target: authoritative |
| D-046 | Dark theme primary. Light theme secondary. |
| D-047 | Agent purple codes all AI output — survives both themes |
| D-048 | Inter (interface) + JetBrains Mono (data). No others. |
| D-049 | Proportional = interface. Monospace = data. Always. |
| D-050 | 4px grid |
| D-051 | Three density modes. Chrome only. |
| D-052 | Command palette: / or Cmd+K, under 50ms, no transition |
| D-053 | Agent bar persistent at panel bottom, collapsed by default |
| D-054 | Agent proposals on log display in purple, accept/reject in place |
| D-055 | Agent confidence: three-dot indicator, never percentage |
| D-056 | Side panel: five tabs, collapses to icons, default collapsed |
| D-057 | Border radius: 6px |
| D-058 | Transitions: 120ms ease-out. Command palette: instant. |
| D-059 | Icons: Lucide only, outlined |
| D-060 | Loading: skeleton screens |
| D-061 | Empty states: designed |
| D-062 | N-D crossover fill: #FCD34D 40% opacity |
| D-063 | Quality flag overlays on curve data always |
| D-080 | Reasoning Ghost: original dimmed, proposed in purple, reasoning badge |
| D-082 | Command palette mixed typography: Inter labels, JetBrains Mono data |

---

## Part 7: Application Architecture

### 7.1 Three-Shell Architecture
```
Shell 1 — Host Shell         window, OS integration, auto-update, crash recovery
Shell 2 — Application Shell  navigation, state, routing, authentication wrapper
Shell 3 — Work Shell         the five petrophysics work surfaces
```

### 7.2 Authentication (D-090)
- Simple deployments: OS username detected automatically. No password required.
  Lock file uses OS username. Zero friction for solo and small team use.
- Enterprise deployments: SSO / LDAP / Active Directory integration.
  Part of the enterprise tier. User logs in once per session.
- Role assigned per project per user by the project Admin.

### 7.3 Five Top-Level Views

| View | Shortcut | Purpose |
|---|---|---|
| Project Home | Cmd+1 | Well grid, project stats, recent activity, active users (Phase 2) |
| Log Display | Cmd+2 | Primary work surface — 80% of user time |
| Analysis Workspace | Cmd+3 | Crossplots, histograms, well correlation, statistics |
| Workflow Builder | Cmd+4 | Node-based computation graph editor |
| Settings | Cmd+5 | Project, preferences, AI config, plugins, users, data management |

### 7.4 First Launch Experience
**Step 0:** Full-screen dark splash. Logo + "Loading..." + progress bar. Under 2 seconds.
**Step 1:** Welcome screen — four options: New Project / Open Project / Sample Data / Demo
**Step 2:** New project — four fields: name, location, coordinate system, depth unit
**Step 3:** Sample data — 5 real wells pre-loaded, four-tooltip guided tour

Auto-load: on subsequent launches, opens last project directly. No welcome screen.
Entire window is a valid drop target when a project is open.

### 7.5 Application States
```
COLD -> LAUNCHING -> IDLE (no project) or PROJECT (recent project auto-loads)
PROJECT -> LOADING (files dropped) -> PROJECT (load complete)
PROJECT -> IDLE (project closed)
```

### 7.6 Technology Stack

| Layer | Technology | Notes |
|---|---|---|
| UI framework | Electron + React + TypeScript | Phase 1 and 2. Tauri eval at Phase 3 start. |
| Component library | shadcn/ui | Command palette, agent bar, side panel |
| Log display canvas | Pixi.js (WebGL) | 50-curve display at 60fps. Sub-100ms target. |
| Backend | Python | DuckDB, data loading, petrophysics computation, AI integration |
| AI layer | Vendor-agnostic | OpenAI, Anthropic, or local Ollama. User chooses in Settings. |

### 7.7 Known Future Complexity
Flagged — decisions deferred to Phase 3:
- Workflow graph determinism: node hashing and recompute invalidation
- Parquet partitioning strategy for 3,000+ well projects
- Multi-user Level 3+ (ClastOS Server — PostgreSQL backend)
- Real-time collaboration (Level 4 — different product)

### 7.8 Locked Application Architecture Decisions

| # | Decision |
|---|---|
| D-064 | Three-shell architecture: Host / Application / Work |
| D-065 | Five top-level views |
| D-066 | Views navigated by Cmd+1-5 and command palette |
| D-067 | First launch: four-option welcome screen |
| D-068 | Sample data ships with application — 5 real wells |
| D-069 | Guided tour: four tooltips maximum, dismissible |
| D-070 | Auto-loads last project on launch |
| D-071 | Five application states: Cold, Launching, Idle, Project, Loading |
| D-072 | Build sequence: Phase 1 (proof) -> Phase 2 (demo) -> Phase 3 (product) |
| D-073 | Phase 1 ends: app opens, creates project, loads LAS, displays GR curve |
| D-074 | Phase 2 ends: depth matching demo runs inside real application |
| D-075 | Electron + React + Python Phase 1/2. Tauri evaluated at Phase 3. |
| D-076 | New project setup: four fields only |
| D-077 | Entire window is valid drop target when project is open |
| D-078 | Analysis Workspace: Crossplots, Histograms, Correlation, Statistics |
| D-085 | Log display canvas: Pixi.js (WebGL) |
| D-091 | Conflict resolution dialog follows accept/reject/modify — never silent |

---

## Part 8: Build Sequence

### Phase 1 — The Proof (Months 1-4)
*Goal: app opens, creates project, loads LAS, displays GR curve*

1. Host Shell — window opens
2. Application Shell — frame, toolbar, side panel skeleton
3. Authentication shell — OS username detection (D-090)
4. Users table + file lock system (D-086, D-088)
5. DuckDB integration — project folder creation, database init
6. LAS 1.2/2.0 loader
7. Depth track + one curve track (Pixi.js canvas)
8. Welcome screen + new project setup
9. project_sessions table + heartbeat (D-089)

### Phase 2 — The Demo (Months 5-8)
*Goal: depth matching demo running inside real application*

1. Full log display — all track types, layers, depth axis interactions
2. Formation tops display
3. Display templates
4. Agent bar + Reasoning Ghost interface (D-080)
5. Integrate depth matching prototype into agent framework
6. Export to PDF
7. Role-based UI permissions (D-088)
8. Presence indicators in UI
9. Soft locks on objects being edited
10. Conflict resolution dialog (D-091)
11. SSO / LDAP integration (enterprise)

### Phase 3 — The Product (Months 9-18)
*Goal: complete enough for design partners to use on real projects*

1. DLIS loader
2. Full loading experience (all five states, all errors)
3. Analysis Workspace
4. Workflow Builder — node editor
5. Uncertainty Engine — P10/P50/P90
6. QC Agent
7. Cross-well intelligence
8. Plugin system (with D-083 contract enforced)
9. Notebook layer
10. Project snapshot archiving (enterprise)
11. Tauri migration evaluation
12. ClastOS Server scoping (if enterprise demand justifies)

---

## Part 9: Features Roadmap

| Priority | Feature | Core Value |
|---|---|---|
| 0 | Agentic Depth Matching (prototype exists) | Launch demo, AI-native proof |
| 1 | Uncertainty Engine | P10/P50/P90 on every computed curve |
| 2 | Workflow Recorder / Computation Graph | Process one well, replay on thousands |
| 3 | Cross-Well Intelligence | Clustering, correlation, trend modeling |
| 4 | AI Interpretation Assistant | Natural language queries, fully local |
| 5 | Agentic QC | Background monitoring for data anomalies |
| 6 | Report Agent | Auto-drafts reports on completed interpretations |
| 7 | Plugin / Extension Marketplace | Community extends the platform |
| 8 | Notebook Layer | Interpretation and reasoning in one place |
| 9 | Project Snapshot Archiving | Enterprise — regulatory and litigation compliance |
| 10 | ClastOS Server | Enterprise — true concurrent multi-user access |

---

## Part 10: Open Questions

| # | Question | Status |
|---|---|---|
| Q-001 | UI framework? | RESOLVED — Electron Phase 1/2, Tauri eval Phase 3 (D-075) |
| Q-002 | Beachhead market? | Open — pain journal + LinkedIn validation |
| Q-003 | Project name? | RESOLVED — ClastOS (D-093) |
| Q-004 | GitHub setup? | RESOLVED — github.com/[username]/clastos |
| Q-005 | First design partners? | Open |

---

## Part 11: Security Philosophy

The software never executes anything it did not explicitly build.

| Principle | Implementation |
|---|---|
| Plugin isolation | Separate process. Crashed plugin cannot crash app. |
| Plugin data access | Read-only vault. Write to DuckDB via API only. |
| Plugin UI injection | Designated zones only. Cannot touch toolbar, side panel, agent bar. |
| Workflow JSON | Validated against strict schema. No arbitrary code execution. |
| Network | No outbound calls by default. Cloud AI is opt-in in Settings. |
| Multi-user | File lock system. Conflict resolution always shown. Never silent. |
| Authentication | OS username (simple) or SSO/LDAP (enterprise) |

---

## Part 12: Glossary

| Term | Definition |
|---|---|
| Project | Self-contained folder — all data, database, metadata for a study |
| Vault | Immutable raw file store. Source of truth. Written once, never modified. |
| Dataset | One coherent collection of curves from one source at one time |
| UWI | Unique Well Identifier — optional, not universal |
| DuckDB | Embedded analytical DB. Hot cache. Single file, no server, SQL standard. |
| Parquet | Columnar file format. Recovery layer. Readable by any tool forever. |
| DTW | Dynamic Time Warping — depth matching prototype algorithm |
| LAS | Log ASCII Standard — most common well log format |
| DLIS | Digital Log Interchange Standard — complex binary format |
| WITSML | Wellsite Information Transfer Standard — real-time drilling |
| Computation Graph | DAG where every curve is a node, every computation an edge |
| quality_flag | 0=good 1=suspect 2=bad 3=missing 4=interpolated |
| parent_curve_id | Pointer from processed curve to its source curve |
| agent_confidence | 0.0-1.0 score on every AI action in audit log |
| SHA-256 | Cryptographic checksum for file integrity |
| is_active | Soft delete flag — objects never hard deleted |
| Display | Full screen view. One open at a time. |
| Panel | One well's log section within a display |
| Track | Vertical column within a panel. Atomic UI unit. |
| Layer | One visual entity within a track |
| Depth track | Singular, leftmost, shows depth and formation tops |
| Uncertainty layer | P10/P90 envelope — first-class layer type |
| Display template | Saved configuration as shareable JSON |
| Formation alignment | Aligning panels by geology not absolute depth |
| Agent purple | #8B5CF6 — visual signature of all AI output |
| Reasoning Ghost | Dimmed original + purple proposed + reasoning badge |
| Authoritative | The emotional target of the design language |
| ClastOS Server | Enterprise tier — PostgreSQL backend for concurrent write access |
| Clast | A fragment of rock — the building block of sedimentary geology. Root of the project name. |
| Inter | Interface typeface — proportional, tabular numerals |
| JetBrains Mono | Data typeface — all numerical and code display |
| Skeleton screen | Loading state showing content shape before data arrives |
| Density mode | Default / Compact / Expanded — affects chrome only |
| Aliases table | Maps non-standard curve names to standard mnemonics |
| Plugin contract | Read-only vault, API-only writes, isolated process |
| Reasoning badge | Hover badge showing agent evidence for a proposal |
| project.lock | File indicating project is open — contains user, machine, heartbeat |
| Heartbeat | 60-second update to project.lock confirming session is alive |
| Stale lock | Lock with heartbeat > 5 minutes old — considered abandoned |
| ClastOS Server | Enterprise tier — PostgreSQL backend for concurrent write access |
| Level 2 multi-user | Sequential write access via file lock — one writer at a time |
| project_sessions | Table tracking who has project open and in what mode |

---

**Version 0.8 — ClastOS. 93 decisions locked.*
*Next session: First code — application shell and project initialization*
*Next session: Project name decision + GitHub setup + first commit structure*
