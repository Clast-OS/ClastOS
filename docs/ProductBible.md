# ClastOS — Product Bible
**Version:** 1.0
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
| 010 | March 2026 | Unit system — project-level, load-time conversion, changeable | D-094 to D-098 |
| 011 | March 2026 | Null value handling — five-step pipeline, registry, ranges | D-099 to D-106 |
| 012 | March 2026 | OSDU alignment — PWLS as aliases source, export mapper, Phase 3 ingestion | D-107 to D-109 |
| 013 | March 2026 | Phase 2 planning — flexible panels, drag-and-drop tracks, PWLS display defaults | D-110 to D-116 |
| 014 | March 2026 | Curve display system — color palettes, multi-curve tracks, overlay groups, innovation space | D-117 to D-122 |
| 015 | March 2026 | Well Canvas rebuild — persistence, multi-curve, properties panel, minimap, tabs | D-123 to D-130 |
| 016 | March 2026 | Workflow Engine — typed ports, smart scanner, node taxonomy, floating window, React Flow + Pixi hybrid | D-131 to D-155 |
| 017 | March 2026 | Crossplot expert review — GPU architecture, depth matching fix, lasso-to-log, eigenellipse, bad hole filter | D-156 to D-172 |
| 018 | March 2026 | Crossplot GPU rendering spec — Arrow IPC, FBO picking, 7-pass pipeline, SPLOM, rock physics plots, SLAs | D-173 to D-182 |
| 019 | March 2026 | Semantic color system, well similarity search, T-SNE fingerprinting, well groups | D-183 to D-187 |
| 020 | March 2026 | Dual Y-axis, core overlay, point appearance, color themes, linked views, UX designer integration | D-188 to D-191 |
| 021 | September 2026 | Project-scoped ontology layer, nested inventory view, legacy tree removal, vault project scoping | D-192, D-195 |
| 022 | September 2026 | Inventory intents, resolver identity guarantees, agent handoff, Pixi theme-token crash fixes | — |
| 023 | September 2026 | Canvas save-loop and close-session hardening, docs reality pass | D-193, D-194, D-196, D-197 |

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
    /Intents/               <- user-authored scope documents (*.intent.json)
    /Skills/                <- project procedure playbooks (override seeds)
    /UserNodes/             <- project user-node contracts (*.node.json)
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
| D-005 | One unit system per project (ft or m), set at creation, changeable after. All data converted to project unit on load. |
| D-006 | Curve processing creates new versioned curves — originals never overwritten |
| D-007 | Legacy connections are read-only import bridges only |
| D-008 | Entire project portable by folder copy, no export step needed |
| D-079 | DuckDB is hot cache. Parquet is recovery layer. Auto re-hydrates if deleted. |
| D-083 | Plugin contract: read-only vault, API-only DuckDB writes, isolated process |
| D-084 | Multi-user detection: warn and offer read-only when project already open |
| D-086 | File lock written at creation; heartbeat loop, stale takeover, and deletion on close are unimplemented |
| D-087 | Stale-lock rule specified (> 5 min = abandonable); no enforcement yet |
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
| unit_system | TEXT | YES | 'ft' or 'm' — set at creation, applies to all data |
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
| unit | TEXT | YES | Standardized unit matching project unit_system |
| unit_conversion_applied | BOOLEAN | YES | Was a unit conversion performed on load? |
| unit_conversion_note | TEXT | NO | e.g. "ft -> m x 0.3048" or "m -> ft x 3.28084" |
| depth_from | REAL | YES | In project unit system |
| depth_to | REAL | YES | In project unit system |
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
| depth | REAL | YES | In project unit system |
| depth_original | REAL | YES | As loaded from file |
| value | REAL | YES, nullable | In project unit system; NULL by design for NaN nulls (flagged via `quality_flag`) |
| value_original | REAL | YES, nullable | As loaded from file; NULL by design for NaN nulls |
| unit_original | TEXT | YES | 'ft' or 'm' — unit of original file |
| quality_flag | INTEGER | YES | 0=good 1=suspect 2=bad 3=missing 4=interpolated |

**Composite PK:** (curve_id, depth)
**Storage order:** clustered by (curve_id, depth) — enforced, not assumed.
**Unit rule:** depth and value are always in the project unit_system. depth_original and value_original are immutable — never changed after load.

---

#### `aliases` (D-081, D-107)
Maps non-standard curve names to standard mnemonics.
Used by loading engine during ANALYZED state to auto-propose identities.
**Builtin entries sourced from PWLS (Practical Well Log Standard) — 45,000+ entries.**
PWLS JSON synced from github.com/OSdu/PWLS on app update.

| Field | Type | Req | Notes |
|---|---|---|---|
| alias_id | TEXT | YES | UUID |
| original_name | TEXT | YES | As found in file e.g. "GR_EDTC", "GAMMA" |
| mnemonic | TEXT | NO | Normalized lookup key (defaults to `original_name`) |
| standard_mnemonic | TEXT | YES | e.g. "GR" |
| pwls_property_id | TEXT | NO | PWLS property ID if sourced from PWLS |
| pwls_tool_class | TEXT | NO | PWLS tool class e.g. "Gamma Ray" |
| quantity_type | TEXT | NO | Canonical measurement family for scope matching |
| confidence | TEXT | YES | high / medium / low |
| source | TEXT | YES | pwls / user_defined / community / file_declared |
| pwls_version | TEXT | NO | PWLS version this entry was synced from |
| added_by | TEXT | NO | FK -> users if user_defined |
| added_date | TIMESTAMP | NO | |
| notes | TEXT | NO | |

---

#### `null_value_registry` (NEW — D-100)
Stores all known null values — builtin, file-declared, and user-defined.
Used by the null resolution pipeline during ANALYZED state.

| Field | Type | Req | Notes |
|---|---|---|---|
| registry_id | TEXT | YES | UUID |
| value | REAL | YES | The null value e.g. -9999.25 |
| label | TEXT | YES | e.g. "LAS standard", "Legacy integer null" |
| source | TEXT | YES | builtin / file_declared / user_defined |
| confidence | TEXT | YES | high / medium / low |
| curve_type | TEXT | NO | If null only applies to specific curve type |
| project_id | TEXT | NO | FK -> projects (project-specific overrides) |
| added_by | TEXT | NO | FK -> users |
| notes | TEXT | NO | |

**Built-in entries (always present):**
```
-9999.25   LAS standard          high
-9999      Truncated LAS null    high
-999.25    Service company alt   medium
-999       Short null            medium
-32768     Legacy integer null   medium
9999       Positive null         low
999        Short positive null   low
1e30       Scientific null       medium
-1e30      Negative sci null     medium
```

---

#### `curve_type_ranges` (NEW — D-101)
Physically realistic value ranges per curve type.
Used for out-of-range detection during null resolution pipeline.

| Field | Type | Req | Notes |
|---|---|---|---|
| curve_type | TEXT | YES | PK e.g. 'GR', 'RHOB', 'NPHI' |
| min_physical | REAL | YES | Minimum physically possible value |
| max_physical | REAL | YES | Maximum physically possible value |
| min_typical | REAL | YES | Typical minimum in most formations |
| max_typical | REAL | YES | Typical maximum in most formations |
| unit | TEXT | YES | Unit these ranges apply to |
| notes | TEXT | NO | |

**Built-in entries:**
```
GR      0      500    0      200    gAPI
RHOB    1.0    3.5    1.8    3.0    g/cm3
NPHI   -0.15   1.0   -0.05  0.45   v/v
RT      0.01   1e5    0.1   1000   ohm.m
DT      40     240    50    140    us/ft
CALI    4      30     6     16     in
PE      0      20     1     8      b/e
```

---

#### `depth_gaps` (NEW — D-105)
Records depth intervals where no measurement exists.
No phantom null rows are inserted — gaps are stored here instead.

| Field | Type | Req | Notes |
|---|---|---|---|
| gap_id | TEXT | YES | UUID |
| curve_id | TEXT | YES | FK -> curves |
| depth_from | REAL | YES | Start of gap in project unit system |
| depth_to | REAL | YES | End of gap in project unit system |
| gap_type | TEXT | YES | no_data / below_resolution / tool_off |
| detected_on_load | BOOLEAN | YES | |
| notes | TEXT | NO | |

---

#### `zone_datasets` / `zone_slots` / `zone_edit_journal`
Named zonations per well with depth-bounded slots. Scope is always through
the `wells` join — no `project_id`. Known gap (D-197): hard-deleted, no
`is_active` yet; new zone work must not extend hard deletion.

| Table | Key fields |
|---|---|
| `zone_datasets` | `id` UUID, `well_id` FK, `name`, `kind`, `envelope_top_md`, `envelope_base_md` |
| `zone_slots` | `id` UUID, `dataset_id` FK, `parent_slot_id` nullable, `ord`, `top_md`, `base_md`, `zone_name` nullable |
| `zone_edit_journal` | append-only edit log per dataset |

---

#### `formation_tops` (D-131)
Formation top picks per well. The fundamental unit of stratigraphic interpretation.
Scope is always through the `wells` join — this table carries no `project_id`.

| Field | Type | Req | Notes |
|---|---|---|---|
| top_id | TEXT | YES | UUID |
| well_id | TEXT | YES | FK -> wells |
| formation_name | TEXT | YES | e.g. "Brent", "Statfjord", "Top Triassic" |
| top_depth_md | REAL | YES | Measured depth in project unit system |
| top_depth_tvd | REAL | NO | True vertical depth, computed from deviation |
| base_depth_md | REAL | NO | Base of the interval, if known |
| base_depth_tvd | REAL | NO | True vertical depth of the base |
| group_name | TEXT | NO | Stratigraphic group |
| age | TEXT | NO | Geologic age |
| lithology | TEXT | NO | Dominant lithology |
| interpreter | TEXT | YES | FK -> users |
| interpretation_date | DATE | YES | |
| confidence | TEXT | NO | high / medium / low |
| method | TEXT | NO | log_correlation / seismic_tie / biostratigraphy |
| notes | TEXT | NO | |
| version_number | INTEGER | YES | Versioned, never deleted |
| is_active | BOOLEAN | YES | Soft delete |

**Import rule:** CSV import maps columns by header name.
Required columns: formation_name, depth_md. All others optional.
If well_name column present, auto-match to wells table.
Duplicate detection: same formation_name + depth within 0.5m = warn user.

---

#### `canvas_documents` (D-124, D-125)
Persistent Well Canvas configurations. One canvas = one named document.
Global scope and template fields (D-139/D-140) are specified but not yet
implemented — every document is project-scoped today.

| Field | Type | Req | Notes |
|---|---|---|---|
| canvas_id | TEXT | YES | UUID |
| project_id | TEXT | YES | FK -> projects |
| name | TEXT | YES | User-chosen e.g. "Triple Combo", "Resistivity Study" |
| canvas_json | TEXT | YES | Full serialized Canvas object (Panel/Track/Curve config) |
| created_by | TEXT | YES | FK -> users |
| created_at | TIMESTAMP | YES | |
| updated_at | TIMESTAMP | YES | |
| is_active | BOOLEAN | YES | Soft delete |

---

#### `workflow_instances` (D-132)
A saved workflow graph — nodes, connections, configuration.

| Field | Type | Req | Notes |
|---|---|---|---|
| workflow_id | TEXT | YES | UUID |
| project_id | TEXT | YES | FK -> projects |
| name | TEXT | YES | e.g. "Formation Eval — Run 1" |
| workflow_json | TEXT | YES | Full graph: nodes, edges, port bindings |
| scope | TEXT | YES | project / global |
| template_only | BOOLEAN | YES | If true: no well bindings, reusable template |
| last_run_at | TIMESTAMP | NO | |
| last_run_by | TEXT | NO | FK -> users |
| created_by | TEXT | YES | FK -> users |
| created_at | TIMESTAMP | YES | |
| status | TEXT | YES | draft / ready / running / complete / error |

---

#### `workflow_executions` (D-133)
Audit trail for every workflow run. Immutable after creation.

| Field | Type | Req | Notes |
|---|---|---|---|
| execution_id | TEXT | YES | UUID |
| workflow_id | TEXT | YES | FK -> workflow_instances |
| started_at | TIMESTAMP | YES | |
| completed_at | TIMESTAMP | NO | Null if still running |
| run_by | TEXT | YES | FK -> users |
| scope_json | TEXT | YES | Which wells/datasets were included |
| result_json | TEXT | YES | Per-well results: curves created, errors, warnings |
| status | TEXT | YES | running / complete / partial / failed |
| triggered_by | TEXT | YES | user / agent / scheduled |

---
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
| md | REAL | YES | In project unit system |
| md_original | REAL | YES | As loaded from file |
| inclination | REAL | YES | Degrees |
| azimuth | REAL | YES | Degrees true north |
| tvd | REAL | YES | Computed, in project unit system |
| tvd_original | REAL | YES | As loaded from file |
| northing | REAL | YES | Project coordinate system |
| easting | REAL | YES | Project coordinate system |
| unit_original | TEXT | YES | 'ft' or 'm' |

---

#### `vault_files`
| Field | Type | Req | Notes |
|---|---|---|---|
| file_id | TEXT | YES | UUID |
| project_id | TEXT | NO | FK -> projects. Stamped on write, backfilled on open (D-192) |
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
            │               ├── curve_data
            │               └── depth_gaps
            ├── formation_tops
            └── audit_log

aliases (project-level lookup table)
null_value_registry (project-level, with builtin entries)
curve_type_ranges (global reference table)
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
| D-012 | Curve data: (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) |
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
| D-094 | All data converted to project unit system on load — once, at load time |
| D-095 | Original values preserved: depth_original, value_original, unit_original on curve_data |
| D-096 | User can change project unit system after creation — triggers full reconversion |
| D-097 | Unit system change requires explicit confirmation with impact summary |
| D-098 | All display, computation, and export uses project unit_system — no runtime conversion |
| D-099 | Null resolution is a five-step pipeline: header null → common null → range check → flat line → gap detection |
| D-100 | null_value_registry table stores all known nulls — builtin, file-declared, user-defined |
| D-101 | curve_type_ranges table stores physically realistic ranges per curve type |
| D-102 | Common nulls differing from declared null flagged in ANALYZED state — user decides, never silent |
| D-103 | Physically impossible values flagged as suspect (quality_flag=1), never silently deleted |
| D-104 | Flat line detection: N consecutive identical values flagged as suspect. Default N=10, configurable. |
| D-105 | Depth gaps stored in depth_gaps table — no phantom null rows inserted into curve_data |
| D-106 | Every file gets a null summary card in ANALYZED state with one-click accept-all |
| D-107 | PWLS (Practical Well Log Standard) is the authoritative source for aliases table builtin entries. Synced from OSDU/GeoSoft PWLS JSON on GitHub. 45,000+ entries. |
| D-108 | ClastOS maintains internal field naming for developer clarity. An OSDU export mapper translates to WKS field names at export time. No internal renaming. |
| D-109 | OSDU ingestion export (full WKS-compliant JSON payloads) is a Phase 3 enterprise feature. |
| D-110 | Flexible multi-panel workspace. Multiple panels per view, freely resizable. Panels linked to master depth axis by default. Unlink is explicit opt-in. |
| D-111 | Track addition by drag from project browser. No dialogs. Drop curve onto canvas = new track appears instantly. |
| D-112 | Panel split by dragging track to panel edge — VS Code pattern. Dragging last track out of a panel removes the panel automatically. |
| D-113 | Track widths snap to grid units of 60px. Default widths: narrow=120px (2 units), normal=180px (3 units), wide=240px (4 units). |
| D-114 | Panels linked to master depth by default. Depth unlinking is explicit opt-in via chain icon on panel header. |
| D-115 | Curve display defaults use two-source architecture: PWLS JSON (property_id, quantity_type, base_unit) synced from GitHub + ClastOS curve_display_defaults table (color, scale, overlay_group). PWLS provides the mapping. ClastOS provides the display decisions. |
| D-116 | Resistivity display default scale: 0.2 – 2000 ohm.m logarithmic. Covers conductive shales to tight carbonates. Physical range remains 0.01 – 100,000 per D-101. |
| D-117 | Multi-curve track palettes: curves of same overlay_group use family palette slots. Curves of different types use their respective primary colors. |
| D-118 | Resistivity depth sequence palette: deep=red, medium=orange, shallow=yellow, micro=lime, rxo=green. Communicates invasion profile visually. |
| D-119 | Track color assignment rules: primary color for first curve, family palette for same-group additions, primary color for cross-group additions, cycle with 60% opacity when palette exhausted. |
| D-120 | Display default scales locked per curve type. Key reversals: NPHI reversed (0.45 to -0.15), DT reversed (140 to 40). Resistivity 0.2–2000 log. |
| D-121 | Auto-layout panel order: gamma_ray, density_neutron, resistivity, sonic, caliper+sp, unassigned. RHOB+NPHI share one panel with dual overlapping scales — non-negotiable. |
| D-122 | Innovation space explicitly defined: agents may innovate in layout construction, visual encoding, responsive density, and color themes. Document and flag innovations for review. |
| D-123 | The log display is named "Well Canvas" throughout all code, UI, and documentation. Never "Log Display" or "Log View". |
| D-124 | Well Canvases are persistent documents in canvas_documents table. All views stay mounted using display:none — never unmounted. Canvas survives view switching and app restart. |
| D-125 | Canvas document model: Canvas → Panels → DepthTrack + Tracks → CurveOnTrack[]. Full display config stored per curve instance. |
| D-126 | Unlimited curves per track. Color from D-119 palette system. Track header shows all curves stacked with live values. |
| D-127 | Properties Panel: 320px right sidebar, slides in on curve click, real-time updates, no Apply button. Shows Identity, Display, Scale, Data Quality, Actions. |
| D-128 | Depth Minimap: 8px strip on depth track right edge. Click=jump, drag=scroll. Eliminates blind scrolling. |
| D-129 | Multi-cursor interval measurement: Shift+click locks first crosshair. Second follows cursor. Shows Δ depth between them. |
| D-130 | Inline scale editing: single-click scale number = editable input. Double-click = auto-scale to visible data. No dialogs. |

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

**ANALYZED** — One card per file. Everything shown: well name, curves, depth range,
sample rate, null value. Aliases table consulted to auto-propose standard mnemonics.
**Null resolution pipeline runs on every curve** — header null check, common null
detection, range check, flat line detection, gap detection. Every file gets a null
summary card showing all null decisions with one-click accept-all (D-106).
Every ambiguity is an attention item with plain-English explanation + proposed fix
+ user choice. Duplicate detection here.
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
| Depth | Primary depth track is fixed leftmost and non-deletable; additional depth tracks can be added as needed |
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
Shading header order is fixed by first-application order and does not change when curves are reordered.

### 5.8 The Depth Axis
- Singular and shared — all tracks in panel share one axis
- Depth track range comes from the min/max depth of plotted curves (not project metadata)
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
| Ctrl/Cmd + drag (track header) | Reorder track |
| Click + drag (track divider) | Resize track |
| Click + drag (panel divider) | Resize panel |
| Click (depth track) | Set depth marker |
| Double-click (track header) | Open configuration |
| Right-click (track header) | Context menu |
| Right-click (canvas) | Context menu: add track, add depth track, crosshair, zoom |
| Drag from well panel | Add curve as new track |
| Drag track off panel | Remove track |

**Keyboard**

| Key | Effect |
|---|---|
| Space | Toggle zoom / scroll mode |
| Arrow Up/Down | Reorder selected curve within track; otherwise scroll increment |
| Page Up/Down | Scroll one panel height |
| Home / End | Top / bottom of well |
| + / - | Zoom in / out |
| Ctrl+Z | Undo display change |
| Ctrl+S | (Disabled) — save via canvas or tab right-click menu |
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

Canvas saves are manual only: right-click the canvas or the canvas tab name to save.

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
| D-034 | Primary depth track is fixed leftmost and non-deletable; additional depth tracks can be added and reordered |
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
Superseded by Part 14 (D-117): the family palettes there are authoritative.
Retained themes from this section: N-D crossover fill `#FCD34D` at 40%
opacity, agent purple `#8B5CF6` locked across themes.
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
Deferred as specified below. The live substitute is slash commands
(`/wells`, `/well <name>`, `/dataset <name>`, `/skill <id>`, SOP triggers):
typed anywhere the agent listens, resolved against the open project, with
approval-gated tools behind every write. The full palette — fuzzy search
across commands, views, wells, curves, workflows, nodes, tops, and templates
plus natural-language AI mode — remains the target. Design constraints
(sub-50ms open, mixed Inter/JetBrains Mono typography, inline multi-step
prompts, no dialogs) still apply when it is built.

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
Superseded: the agent lives in the right-dock `AgentPanel` (purple toolbar
affordance), not a bottom bar. What survives from this section: agent output
in purple, every response ending with executable suggested actions, and the
accept/reject/modify philosophy — enforced today through tool-approval cards
and the deferred-approval queue, plus in-canvas proposal cards for zone
proposals from any agent surface (panel or terminal). The
scan-line Ghost overlay itself is deferred.

#### Agent Confidence
```
Three dots full   = High — agent is certain
Two dots one empty = Medium — worth reviewing
One dot two empty  = Low — treat as hypothesis
```
Never a percentage.

### 6.8 The Side Panel
Live shape: the `ProjectBrowserDock` hosts Explorer / Palette / Zones /
Inventory tabs (Inventory = intent authoring). The five-tab W·C·T·F·H
collapse-to-icons scheme below remains a valid target but is not what ships.
Default: dock visible; content follows the active workspace tab.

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
| D-052 | Command palette specified; live substitute is slash commands (deferred) |
| D-053 | Agent surface is the right-dock panel with approval cards (bar deferred). External MCP workspace allowed as a secondary surface for terminal harnesses (panel stays primary; proposal decisions stay in-app) |
| D-054 | Agent proposals on log display in purple, accept/reject in place (live for zone proposals via the proposal queue; scan-line Ghost overlay still deferred) |
| D-055 | Agent confidence: three-dot indicator, never percentage |
| D-056 | Side panel: dock with Explorer / Palette / Zones / Inventory (5-tab scheme deferred) |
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

### 7.3 Views

Live shape is a FlexLayout workspace of plots (Well Canvas, crossplot,
histogram, workflow, settings, coverage) rather than five fixed views. The
table below is the target information architecture, not the current layout.

| View | Shortcut | Purpose |
|---|---|---|
| Project Home | Cmd+1 | Well grid, project stats, recent activity, active users (Phase 2) |
| Well Canvas | Cmd+2 | Primary work surface — 80% of user time |
| Analysis Workspace | Cmd+3 | Crossplots, histograms, well correlation, statistics |
| Workflow Builder | Cmd+4 | Node-based computation graph editor |
| Settings | Cmd+5 | Project, preferences, AI config, plugins, users, data management |

### 7.4 First Launch Experience
**Step 0:** Full-screen dark splash. Logo + "Loading..." + progress bar. Under 2 seconds.
**Step 1:** Welcome screen — four options: New Project / Open Project / Sample Data / Demo
**Step 2:** New project — four fields: name, location, coordinate system, depth unit
**Step 3:** Sample data — deferred. The welcome screen carries a disabled
Sample Data card; no wells ship and no guided tour runs yet.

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
| Component library | Tailwind CSS + custom theme tokens | No component library (AGENTS.md): command palette, agent bar, side panel specs in this Bible are deferred or substituted |
| Log display canvas | Pixi.js (WebGL) | 50-curve display at 60fps. Sub-100ms target. |
| Backend | Python | DuckDB, data loading, petrophysics computation, AI integration |
| AI layer | Vendor-agnostic | OpenAI, Anthropic, local Ollama, or a local llama.cpp server (`llama_cpp` provider). User chooses in Settings. |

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
| D-065 | Five views specified; live app is a FlexLayout workspace (deferred) |
| D-066 | Cmd+1-5 + palette navigation specified; live uses dock/tabs + slash (deferred) |
| D-067 | First launch: four-option welcome screen |
| D-068 | Sample data: deferred (welcome card disabled, nothing ships) |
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
| 11 | OSDU Export | Enterprise — WKS-compliant JSON payloads for OSDU ingestion |

---

## Part 10: OSDU Alignment

### 10.1 What OSDU Is
The Open Subsurface Data Universe (OSDU) is an industry-standard data platform
that defines a common set of APIs and Well-Known Schemas (WKS) for subsurface
data management. It is not software — it is a standard that software can speak.

ClastOS aligns with OSDU at three levels with increasing depth over phases.

### 10.2 Level 1 — PWLS (Active Now — D-107)
The Practical Well Log Standard (PWLS) is an OSDU-maintained registry of
45,000+ logging tool channel entries — every service company mnemonic ever
used, mapped to a standard property hierarchy.

**What ClastOS does:**
- Aliases table builtin entries sourced entirely from PWLS JSON
- PWLS synced from github.com/OSdu/PWLS on every app update
- Every curve mnemonic in every LAS or DLIS file maps against PWLS on load
- PWLS property ID and tool class stored on each alias entry for traceability

**Result:** The loading engine auto-identifies virtually any curve mnemonic
from any service company without manual curation.

### 10.3 Level 2 — Field Mapping (Export Time — D-108)
OSDU WKS field names differ from ClastOS internal names. ClastOS maintains
its own cleaner internal naming for developer clarity.

An OSDU export mapper translates at export time:

| ClastOS | OSDU WKS | Notes |
|---|---|---|
| well_name | FacilityName | |
| uwi | FacilityID | |
| depth_from | TopMeasuredDepth | |
| depth_to | BottomMeasuredDepth | |
| sample_rate | SamplingInterval | |
| curve_name | Mnemonic | |
| unit | CurveUnit | |
| dataset_name | Name | |

No internal renaming. Translation happens only at export.

### 10.4 Level 3 — OSDU Ingestion Export (Phase 3 Enterprise — D-109)
Full OSDU compliance requires WKS-formatted JSON payloads with ACL,
legal tags, and data partition IDs — infrastructure that only exists
in enterprise OSDU deployments (AWS, Azure, GCP).

**Phase 3 enterprise feature:** "Export to OSDU" action that:
1. Takes a ClastOS project or selection of wells
2. Translates all data to WKS-compliant JSON
3. Applies user-provided ACL, legal tags, and partition ID
4. Posts to a user-specified OSDU endpoint
5. Reports success/failure per record with full audit log entry

**Enterprise objection response:**
"Does ClastOS work with OSDU?"
→ "Yes. We use PWLS for curve standardization from day one.
   Our OSDU Export feature generates WKS-compliant payloads
   ready for ingestion into your OSDU instance."

### 10.5 OSDU Alignment Summary

| Area | Action | Phase |
|---|---|---|
| PWLS curve registry | Aliases table seeded from PWLS | Phase 1 — now |
| Field name mapping | OSDU export mapper | Phase 2 |
| Full WKS ingestion | OSDU Export enterprise feature | Phase 3 |
| OSDU read connector | Pull data from OSDU into ClastOS | Future |

---

## Part 11: Open Questions

| # | Question | Status |
|---|---|---|
| Q-001 | UI framework? | RESOLVED — Electron Phase 1/2, Tauri eval Phase 3 (D-075) |
| Q-002 | Beachhead market? | Open — pain journal + LinkedIn validation |
| Q-003 | Project name? | RESOLVED — ClastOS (D-093) |
| Q-004 | GitHub setup? | RESOLVED — github.com/[username]/clastos |
| Q-005 | First design partners? | Open |

---

## Part 12: Security Philosophy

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

## Part 13: Glossary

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
| Depth track | Primary depth track is leftmost and fixed; additional depth tracks are optional depth references |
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
| Aliases table | Maps non-standard curve names to standard mnemonics — seeded from PWLS |
| OSDU | Open Subsurface Data Universe — industry standard data platform and schema set |
| PWLS | Practical Well Log Standard — 45,000+ curve mnemonic registry maintained by OSDU/GeoSoft |
| WKS | Well-Known Schema — OSDU's JSON schema format for subsurface data types |
| OSDU Export | Phase 3 enterprise feature — generates WKS-compliant JSON for OSDU ingestion |
| Plugin contract | Read-only vault, API-only writes, isolated process |
| Reasoning badge | Hover badge showing agent evidence for a proposal |
| project.lock | File indicating project is open — contains user, machine, heartbeat |
| Heartbeat | 60-second update to project.lock confirming session is alive |
| Stale lock | Lock with heartbeat > 5 minutes old — considered abandoned |
| ClastOS Server | Enterprise tier — PostgreSQL backend for concurrent write access |
| Level 2 multi-user | Sequential write access via file lock — one writer at a time |
| project_sessions | Table tracking who has project open and in what mode |

---

*Living document — decisions D-001 to D-197. Status suffixes (deferred / unimplemented / live substitute) added September 2026; see Session Log.*
*Next: TASK-004 DuckDB schema — assign to Antigravity*

---

## Part 14: Curve Display System (Phase 2)

### 14.1 Philosophy

Every curve rendered in ClastOS carries visual meaning through color, scale, and position. The display system is designed around three principles:

**Familiarity** — Petrophysicists have muscle memory for curve colors. GR is green. Resistivity is red/orange. Density is gold. We match industry convention where it exists and define our own where it does not.

**Harmony** — Multiple curves on the same track must be immediately distinguishable without being visually aggressive. Colors are chosen from curated family palettes that work together on a dark background.

**Intelligence** — The system assigns colors and scales automatically based on PWLS property mapping. The user never needs to configure a new well from scratch.

---

### 14.2 Primary Curve Colors

One primary color per curve family. Used when a single curve of that type is on a track.

| Family | Primary Color | Hex | Rationale |
|---|---|---|---|
| Gamma Ray | Emerald | `#10B981` | Industry convention — GR is green |
| Computed GR | Dark Emerald | `#059669` | Variant of GR family |
| Bulk Density | Amber | `#F59E0B` | Warm, high contrast, distinct from GR |
| Neutron Porosity | Blue | `#3B82F6` | Cold/porous connotation, classic |
| Deep Resistivity | Red | `#EF4444` | High contrast, danger = high res |
| Medium Resistivity | Orange | `#F97316` | Warm red — depth sequence |
| Shallow Resistivity | Yellow | `#EAB308` | Lightest in depth sequence |
| Sonic DT | Violet | `#8B5CF6` | Acoustic — distinct from all others |
| Sonic DTS | Lavender | `#A78BFA` | Shear variant of sonic family |
| Caliper | Slate | `#94A3B8` | Geometric, neutral |
| Spontaneous Potential | Cyan | `#06B6D4` | Electrical — cool and distinct |
| Photoelectric | Pink | `#EC4899` | Unique — nothing else is pink |
| Temperature | Rose | `#F43F5E` | Heat connotation |
| Bit Size | Dark Slate | `#64748B` | Companion to caliper |
| Unknown | Grey | `#6B7280` | Neutral — no assumption |

---

### 14.3 Multi-Curve Track Palettes (D-117)

When multiple curves share the same track, colors are assigned from a family palette. Palettes are ordered — the first curve gets slot 1, second gets slot 2, etc.

**Rule: curves of the same overlay_group on the same track use their family palette. Curves of different types use their respective primary colors.**

#### Gamma Ray Family Palette
```
Slot 1: #10B981  (emerald)
Slot 2: #34D399  (lighter emerald)
Slot 3: #6EE7B7  (mint)
Slot 4: #A7F3D0  (pale mint)
Slot 5: #D1FAE5  (near white mint — last resort)
```
Used for: GR, CGR, SGR, HSGR, THORIUM, URANIUM, POTASSIUM

#### Density Family Palette
```
Slot 1: #F59E0B  (amber)
Slot 2: #FBBF24  (bright amber)
Slot 3: #FCD34D  (light gold)
```
Used for: RHOB, RHOZ, DEN, ZDEN, BDCF

#### Neutron Family Palette
```
Slot 1: #3B82F6  (blue)
Slot 2: #60A5FA  (light blue)
Slot 3: #93C5FD  (sky blue)
```
Used for: NPHI, TNPH, NEU, PHIN, CNCF

#### Resistivity Depth Sequence Palette (D-118)
Resistivity curves use a deliberate depth sequence — deep curves are red (hot = tight formation), shallow curves are cooler colors. This is semi-industry-standard and immediately communicates invasion profile.
```
Deep:    #EF4444  (red)
Medium:  #F97316  (orange)
Shallow: #EAB308  (yellow)
Micro:   #84CC16  (lime)
Rxo:     #22C55E  (green — flushed zone)
```
Used for: RDEP/ILD/LLD → RMED/ILM/LLS → RSHA/SFL → MSFL/RXOZ

#### Sonic Family Palette
```
Slot 1: #8B5CF6  (violet — compressional DT)
Slot 2: #A78BFA  (lavender — shear DTS)
Slot 3: #C4B5FD  (light violet)
```
Used for: DT, AC, DTC, DTCO, DTS, DTSM

---

### 14.4 Track Color Assignment Rules (D-119)

When a curve is added to a track:

1. Look up curve's `pwls_property_id` → `overlay_group`
2. If track is empty: assign primary color for that overlay_group
3. If track already has curves:
   - If existing curves share the same overlay_group: assign next slot in family palette
   - If existing curves are different types: assign primary color of the new curve's type
4. If all palette slots are exhausted: cycle back to slot 1 with 60% opacity
5. User can always override color manually — override is stored per track, not per curve type

---

### 14.5 Display Default Scales (D-116, D-120)

| Curve Type | Scale Min | Scale Max | Type | Reversed | Notes |
|---|---|---|---|---|---|
| Gamma Ray | 0 | 150 | linear | no | GAPI |
| Bulk Density | 1.95 | 2.95 | linear | no | G/CC |
| Neutron Porosity | 0.45 | -0.15 | linear | **yes** | V/V — reversed by convention |
| Deep Resistivity | 0.2 | 2000 | **log** | no | OHMM (D-116) |
| Medium Resistivity | 0.2 | 2000 | **log** | no | OHMM |
| Shallow Resistivity | 0.2 | 2000 | **log** | no | OHMM |
| Sonic DT | 140 | 40 | linear | **yes** | US/F — fast=right convention |
| Sonic DTS | 240 | 40 | linear | **yes** | US/F |
| Caliper | 6 | 16 | linear | no | IN |
| SP | -100 | 50 | linear | no | MV |
| PE | 0 | 10 | linear | no | B/E |
| Temperature | 0 | 200 | linear | no | DEGC |

---

### 14.6 Overlay Groups and Auto-Layout (D-121)

When a well is opened, ClastOS auto-creates panels by grouping curves into overlay_groups. Panel creation order:

```
Panel 1: gamma_ray
Panel 2: density_neutron (RHOB and NPHI on same panel — the classic overlay)
Panel 3: resistivity  
Panel 4: sonic
Panel 5: caliper + sp (combined — small tracks)
Panel 6+: any unassigned curves
```

The density+neutron overlay on the same panel is the most important automatic decision in the display system. It is the standard log presentation taught in every petrophysics course. ClastOS must get this right automatically.

RHOB and NPHI share a panel but each has their own scale. The visual crossover between RHOB and NPHI is how lithology is read. This is not two tracks — it is one panel with two overlapping scales.

---

### 14.7 Innovation Space (D-122)

ClastOS display agents and developers are explicitly encouraged to innovate in these areas:

**Layout construction**: The panel grid is a starting point, not a prison. Agents may propose non-standard layouts — stacked panels, mini-tracks, overview strips — when they serve a clear user need. Document the innovation in a comment and flag it for review.

**Visual encoding**: Beyond line color, agents may use line weight (thin for reference curves, thick for primary), line style (solid/dashed/dotted for curve confidence), fill (shaded area between two curves for pay zone indication), and background color (track background tint for lithology indication).

**Responsive density**: At low zoom (many depths visible), curves may be rendered as area fills rather than lines. At high zoom (few depths visible), sample points may be shown as dots. The rendering mode adapts to information density.

**Color themes**: The dark theme is primary. A light theme (for PDF export and field tablets in sunlight) is planned for Phase 3. All color assignments must work in both themes — define both dark and light variants for every palette slot.


---

## Part 15: Well Canvas Architecture (Phase 2)

### 15.1 Name

The log display is called "Well Canvas" throughout all code, UI, and documentation. Never "Log Display", never "Log View", never "Viewer". The name reflects that this is an infinite creative workspace, not a passive display. Decision D-123.

### 15.2 Persistence Model (D-124)

Well Canvases are persistent documents stored in the `canvas_documents` table in DuckDB. A canvas survives:
- View switching (all views stay mounted, use display:none not unmount)
- App restart (loaded from DB on project open)
- Accidental clicks (no destructive actions without confirmation)

When a project is opened, all its canvases are loaded from DB into the canvasStore. The last active canvas is restored with its exact viewport position.

### 15.3 Canvas Document Model (D-125)

A Canvas is a named document containing:
- One or more Panels (depth-aligned columns)
- Each Panel has a DepthTrack + one or more Tracks
- Each Track holds one or more CurveOnTrack instances
- Each CurveOnTrack has full display configuration (color, scale, line width, opacity, visible)
- Each Panel has its own viewport (depthFrom, depthTo)
- Panels are linked to master viewport by default (D-114)

This model supports unlimited curves per track, unlimited tracks per panel, and unlimited panels per canvas.

### 15.4 Multi-Curve Tracks (D-126)

There is no limit on curves per track. Color assignment follows D-119. The track header shows all curves stacked vertically with their live values. Clicking any curve row in the header selects that curve and opens the Properties Panel.

### 15.5 Properties Panel (D-127)

Clicking any curve on the canvas opens a 320px Properties Panel that slides in from the right. The canvas does not shrink. The panel shows: Identity, Display (color/linewidth/opacity), Scale (min/max/type/reversed), Data Quality, and Actions. All changes apply in real-time with no Apply button. This is the fastest curve configuration interface in the industry.

### 15.6 Depth Minimap (D-128)

An 8px strip on the right edge of the depth track shows a minimap of the full well. The current viewport is shown as a highlighted region. Click = jump. Drag region = scroll. This eliminates blind scrolling through thousands of meters.

### 15.7 Multi-Cursor Depth Measurement (D-129)

Shift+click locks the first crosshair. The second crosshair follows the cursor. The depth interval between them is shown as "Δ 23.4 m". This makes zone thickness measurement instantaneous.

### 15.8 Inline Scale Editing (D-130)

Single-click on a scale number in the track header makes it editable inline. No dialogs, no property sheets. The canvas redraws on Enter. Double-click auto-scales to data range in current viewport.

---

## Part 16: Object Scope Model (D-139)

### 16.1 The Three Levels

Every object in ClastOS exists at one of three levels. Level determines visibility and sharing behaviour.

```
Level 0 — ClastOS Global
  Visible across all projects on this installation.
  Shared by all users on this machine.
  Examples: builtin workflow templates, curve display defaults,
            PWLS aliases, global canvas templates, saved ML models.

Level 1 — Project
  Visible only within a specific project.
  Shared by all users with access to that project.
  Examples: wells, datasets, curves, formation tops,
            project canvas documents, project workflow instances,
            project-specific aliases.

Level 2 — Well
  Visible only within a specific well.
  Examples: per-well canvas documents, per-well interpretation notes.
```

### 16.2 Scope Assignment Rule (D-140)

When saving any reusable object (canvas template, workflow template, ML model), the user is presented with a single binary choice:

```
Save scope:
  ○ This project only   — visible in [Project Name] only
  ● All ClastOS projects — available in every future project
```

One choice. No concept of "libraries", "shared folders", or "workspaces" exposed to the user. Status: schema exists on `workflow_instances` only; `canvas_documents` has no scope columns and no promote/demote UI exists. Deferred.

### 16.3 Promotion and Demotion (D-141 — deferred)

Specified but unimplemented: no promote/demote affordances exist in the UI.
Any project-scoped object can be promoted to global at any time:
- Right-click a canvas template → "Make available to all projects"
- Right-click a workflow → "Promote to global template"

Any global object can be demoted to a project copy:
- Right-click a global template → "Copy to this project"
- Creates a new project-scoped copy. Original global is unaffected.

### 16.4 Built-in vs User Objects

Built-in objects (shipped with ClastOS) are always global and read-only. They cannot be deleted, only hidden. Users can create copies and modify them.

| Object Type | Built-in | User-Created |
|---|---|---|
| Workflow templates | Yes (8 standard workflows) | Yes |
| Canvas templates | Yes (Triple Combo, Quad Combo, Resistivity Study) | Yes |
| Node definitions | Yes (all nodes) | Phase 3 — plugin nodes |
| PWLS aliases | Yes (45,000+ entries) | Yes (additions) |
| Curve display defaults | Yes | Yes (overrides) |

---

## Part 17: Workflow Engine (D-131 to D-138)

### 17.1 Philosophy

The Workflow Engine is a typed computation graph. Data flows through nodes connected by typed edges. Every node declares what curves it needs and what curves it produces. The engine scans all wells before execution and identifies exactly which datasets can participate.

This makes ClastOS the first petrophysics tool where the software knows which wells it can work on before being asked. A petrophysicist with 200 wells does not configure each one — they build one workflow, the engine finds compatible wells, they confirm, it runs.

### 17.2 The Floating Workflow Window (D-142)

The Workflow Builder lives in a detachable floating window, not in a tab.

**Behaviour:**
- Opens via Cmd+W or toolbar icon or command palette
- Default position: right half of screen, full height
- Detachable: drag title bar to undock. Drag to screen edge to re-dock.
- On dual-monitor setups: can float on screen 2 while Well Canvas stays on screen 1
- Closing the window does not stop a running workflow — execution continues in background
- Running workflows show a subtle pulsing indicator on the toolbar icon

**Why not a tab (D-142 rationale):** The workflow feeds the canvas. They need to be visible simultaneously. A tab forces a context switch at exactly the moment the user wants to see workflow results appear in the canvas. The floating window eliminates this friction — run the workflow, watch curves appear live in the canvas behind it.

### 17.3 Rendering Architecture (D-143)

The Workflow Builder uses a hybrid rendering approach:

**React Flow** — handles the graph layer:
- Node positioning and drag-and-drop
- Connection routing between ports
- Canvas pan and zoom
- Node selection, multi-select, delete
- Mini-map of the full workflow graph

**Pixi.js** — renders inside each node:
- Live micro-preview of input/output curves (thumbnail ~120×60px)
- Updates in real-time as data flows through
- Shows the transformation: left port = input curve, right port = output curve
- Uses the same rendering code as Well Canvas (shared CurveTrack renderer)
- For nodes with no data yet: shows a placeholder waveform in muted color

**Why this is innovative:** No petrophysics workflow tool shows live data previews inside nodes. KNIME shows table row counts. n8n shows item counts. ClastOS shows actual curve shapes. A petrophysicist can see the Vshale transformation happening inside the node before committing to a run.

### 17.4 Typed Port System (D-144)

Every node port has a declared type drawn from PWLS quantity_types:

```
Port Type           Accepts
─────────────────────────────────────────────────
curve:gamma_ray     GR, CGR, SGR, HSGR
curve:bulk_density  RHOB, RHOZ, DEN, ZDEN
curve:neutron_porosity  NPHI, NEU, TNPH, PHIN
curve:deep_resistivity  RDEP, ILD, LLD, RT
curve:resistivity   any resistivity curve
curve:compressional_dt  DT, AC, DTCO, DTC
curve:shear_dt      DTS, DTSM
curve:vshale        any Vshale curve (computed or loaded)
curve:porosity      any porosity curve
curve:saturation    any saturation curve
curve:any           any curve regardless of type
formation_tops      a formation tops table
scalar:Rw           water resistivity value
scalar:a            Archie cementation factor
scalar:m            Archie cementation exponent
scalar:n            Archie saturation exponent
model               a trained ML model artifact
well_set            a collection of wells
```

**Connection rules:**
- curve:gamma_ray connects to curve:gamma_ray ✓
- curve:gamma_ray connects to curve:any ✓
- curve:gamma_ray connects to curve:bulk_density ✗ — type mismatch, shown as red connection
- scalar connects to scalar only ✓
- model connects to model port only ✓

Mismatched connections are shown in red with an error tooltip. They cannot be executed.

### 17.5 Node Taxonomy (D-145)

#### Source Nodes
```
Well Selector       → outputs: well_set
                      UI: searchable well list with checkboxes
Dataset Filter      → inputs: well_set → outputs: filtered well_set
                      UI: filter by dataset_type, date range, curve presence
Curve Picker        → inputs: well_set + port_type → outputs: curve
                      UI: shows which wells have matching curves
Scalar Input        → outputs: scalar
                      UI: number input with unit label
                      Examples: Rw, a, m, n, matrix density
Formation Tops Loader → outputs: formation_tops
                      UI: dropdown of loaded tops sets
```

#### QC Nodes
```
Null Handler        → inputs: curve:any → outputs: curve
                      Operations: flag / interpolate / remove
Spike Detector      → inputs: curve:any → outputs: curve, quality_flags
                      Method: median filter, configurable window and threshold
Range Validator     → inputs: curve:any → outputs: curve, quality_report
                      Uses curve_type_ranges table from D-101
Depth Shifter       → inputs: curve:any + reference:curve:any → outputs: shifted_curve
                      Method: DTW (existing prototype), configurable window
Depth Gap Detector  → inputs: curve:any → outputs: gap_report
```

#### Petrophysical Computation Nodes
```
Vshale GR Linear    → inputs: curve:gamma_ray, scalar:GR_clean, scalar:GR_shale
                       outputs: curve:vshale

Vshale Larionov     → inputs: curve:gamma_ray
                       outputs: curve:vshale
                       (uses built-in Larionov equation, old/young rock toggle)

Porosity NPHI-NDEN  → inputs: curve:bulk_density, curve:neutron_porosity
                       outputs: curve:porosity
                       (standard density-neutron crossplot porosity)

Porosity Sonic      → inputs: curve:compressional_dt, scalar:DT_matrix, scalar:DT_fluid
                       outputs: curve:porosity
                       (Wyllie time-average equation)

Archie Sw           → inputs: curve:resistivity, curve:porosity,
                               scalar:Rw, scalar:a, scalar:m, scalar:n
                       outputs: curve:saturation

Permeability Timur  → inputs: curve:porosity, curve:saturation
                       outputs: curve:permeability
                       (Timur-Coates equation)

Multimineral Solver → inputs: curve:gamma_ray, curve:bulk_density,
                               curve:neutron_porosity, curve:compressional_dt (optional)
                       outputs: curve:vshale, curve:vcalcite, curve:vdolomite, curve:porosity
                       (simultaneous linear solver, configurable mineral endpoints)
```

#### Machine Learning Nodes
```
Feature Builder     → inputs: curve:any[] (multiple)
                       outputs: feature_matrix
                       UI: drag curves to feature slots, preview correlation matrix

Model Trainer       → inputs: feature_matrix, target:curve:any
                       outputs: model
                       Algorithms: Random Forest, XGBoost, Neural Net (configurable)
                       UI: hyperparameter panel, training progress bar

Model Applier       → inputs: model, feature_matrix
                       outputs: curve:predicted
                       (applies trained model to any compatible well set)

Cross Validator     → inputs: model, feature_matrix
                       outputs: cv_report
                       (k-fold cross validation, shows R², RMSE per fold)

Feature Importance  → inputs: model
                       outputs: importance_report
                       (bar chart of feature importances inside node)
```

#### Visualization Nodes (outputs to canvas)
```
Canvas Plot         → inputs: curve:any
                       Side effect: adds curve to active Well Canvas
                       UI: configure color, scale, track assignment

Crossplot           → inputs: curve:any (x), curve:any (y), color:curve:any (optional)
                       outputs: crossplot_view in Analysis Workspace
                       (opens Analysis Workspace Cmd+3 with result)

Histogram           → inputs: curve:any
                       outputs: histogram_view

Well Correlation    → inputs: well_set, curve_type
                       outputs: correlation_view
                       Phase 3 — deferred
```

#### Output Nodes
```
Curve Writer        → inputs: curve:any
                       Writes new curve to DuckDB following D-006
                       (versioned, parent_curve_id set, processing_note required)
                       UI: configure output curve name and dataset assignment

Report Generator    → inputs: any
                       outputs: PDF/PNG to /exports/
                       Phase 3

OSDU Exporter       → inputs: well_set
                       outputs: WKS JSON payloads
                       Phase 3 enterprise
```

### 17.6 The Smart Scanner (D-146)

Before any workflow can be executed, the Smart Scanner evaluates compatibility across all wells in scope.

**Process:**
1. User clicks [Scan Wells] or [Run] — scan runs automatically before execution
2. For each well → for each dataset: check if all required_input ports can be satisfied
   using PWLS alias mappings (same mappings used by the display system)
3. Produces a compatibility matrix:

```
Well            Dataset         Status      Missing
──────────────────────────────────────────────────────────
15/9-19         Raw LAS         FULL ✓      —
15/9-F4         Processed       PARTIAL ✓   DT (sonic porosity skipped)
31/2-1          Raw LAS         SKIP ✗      DEN, NEU
31/2-7          Raw LAS         SKIP ✗      GR
```

**FULL** — all required inputs present. Will run completely.
**PARTIAL** — required inputs present, optional inputs missing. Will run with reduced output.
**SKIP** — one or more required inputs missing. Will not run. Reason shown.

The user can:
- Proceed with FULL + PARTIAL wells only
- Expand a SKIP entry to see exactly what is missing and why
- Override a SKIP manually (advanced — not recommended)

**This is the feature no competitor has.** Techlog requires the user to configure each well manually. ClastOS tells you which wells it can process before you ask.

### 17.7 Predefined Workflow Templates (D-147)

Eight built-in templates ship with ClastOS. All are global scope, read-only, copyable.

```
1. Basic QC
   Null Handler → Spike Detector → Range Validator → Curve Writer
   Minimum viable data cleaning pipeline.

2. Vshale from GR
   Curve Picker (GR) → Vshale Larionov → Canvas Plot → Curve Writer
   Simplest interpretation workflow. Single-node result.

3. Total Porosity
   Curve Picker (DEN) + Curve Picker (NEU) → Porosity NPHI-NDEN → Canvas Plot → Curve Writer
   Standard density-neutron crossplot porosity.

4. Archie Water Saturation
   Curve Picker (RT) + Porosity NPHI-NDEN + Scalar (Rw, a, m, n) → Archie Sw → Canvas Plot → Curve Writer
   Classic deterministic Sw. Requires porosity from template 3 or pre-existing.

5. Formation Evaluation (Standard)
   Vshale Larionov → Porosity NPHI-NDEN → Archie Sw → Canvas Plot (all) → Curve Writer (all)
   The full triple-combo interpretation. The most-used workflow in petrophysics.
   Compatible wells: any dataset with GR + DEN + NEU + RT.

6. Depth Shift (DTW)
   Curve Picker (reference) + Curve Picker (MWD) → Depth Shifter → Canvas Plot → Curve Writer
   Wires the existing DTW prototype as a proper workflow node.

7. ML Permeability Prediction
   Feature Builder (GR, DEN, NEU, DT) → Model Trainer (target: CPERM) → Cross Validator
   → Model Applier → Canvas Plot → Curve Writer
   Trains on wells with core permeability, applies to all compatible wells.

8. Full QC + Formation Evaluation
   Templates 1 + 5 chained. The complete workflow from raw data to interpreted results.
   Recommended as the default workflow for any new well dataset.
```

### 17.8 Workflow Execution Model (D-148)

**Execution is always a proposal, never automatic (D-053 reaffirmed).**

1. User initiates run (button or command palette)
2. Smart Scanner runs (< 2 seconds for most projects)
3. Execution proposal shown:
   - Which wells will run (FULL/PARTIAL/SKIP)
   - Which curves will be created
   - Estimated run time
   - Any warnings (e.g. "Rw value of 0.04 seems low for this basin")
4. User chooses: [Accept] [Modify] [Cancel]
5. On Accept: execution begins
   - Each node runs in topological order
   - Progress shown per node per well
   - Failures are isolated — one well failing does not stop others
6. On completion: results summary
   - Curves created count
   - Wells processed
   - Errors and warnings
   - [Open in Well Canvas] shortcut

**Execution is always logged** in workflow_executions table (D-133).
Every created curve has parent_curve_id and processing_note set (D-006).
The audit trail is complete and permanent.

### 17.9 Node Visual Design (D-149)

Each node in the React Flow canvas has a consistent visual structure:

```
┌─────────────────────────────────────┐
│ ● Vshale (Larionov)          [⚙] [×]│  ← header: type color dot, name, config, delete
├─────────────────────────────────────┤
│  ┌──────────┐    ┌──────────┐       │
│  │ GR input │    │ Vsh out  │       │  ← Pixi.js micro-preview (120×60px each)
│  │ [curve]  │    │ [curve]  │       │
│  └──────────┘    └──────────┘       │
├─────────────────────────────────────┤
│  ○ GR          ●────────────  Vsh ○ │  ← ports: left=inputs, right=outputs
└─────────────────────────────────────┘
```

**Node header colors by category:**
- Source nodes: `#1E3A5F` (dark blue)
- QC nodes: `#3D2B1F` (dark amber)
- Computation nodes: `#1A3A2A` (dark green)
- ML nodes: `#2D1B4E` (dark violet)
- Visualization nodes: `#1A2A3A` (dark teal)
- Output nodes: `#2A2A2A` (dark grey)

**Port dots:**
- Unconnected input: hollow circle `○` red `#EF4444`
- Unconnected output: hollow circle `○` grey `#64748B`
- Connected: filled circle `●` with curve type color
- Type mismatch connection: red line with `⚠` icon on hover

**Micro-preview (Pixi.js):**
- Background: `#0A0E14`
- Curve: rendered at 1px line width using ClastOS palette colors
- No data yet: dashed outline rectangle with curve type icon centered
- Running: animated scan line sweeping left to right
- Complete: static curve render, no animation

### 17.10 AI Orchestration via Command Palette (D-150)

The command palette (Cmd+K) is the natural language entry point for the workflow engine.

**User intent examples and AI responses:**

```
"run formation evaluation"
→ Proposes: Formation Evaluation (Standard) template
  Scans wells, shows compatibility matrix
  [Accept] [Modify] [Cancel]

"what wells have GR and resistivity"
→ Runs scanner with those requirements
  Shows list: "12 wells match. 3 missing resistivity."
  No execution — information only

"train a permeability model using wells with core data"
→ Proposes: ML Permeability Prediction template
  Finds wells with CPERM or KAIR curves
  Configures Feature Builder with GR, DEN, NEU, DT
  [Accept] [Modify] [Cancel]

"depth shift all MWD curves against wireline"
→ Proposes: Depth Shift (DTW) template
  Finds well pairs with both MWD and wireline datasets
  [Accept] [Modify] [Cancel]

"why did the multimineral fail on well 31/2-1"
→ Reads last execution log for that well
  "Missing curves: DEN (bulk_density), NEU (neutron_porosity).
   Dataset 'Raw LAS' contains only GR, DT, CALI."
  Suggests: "Load a density-neutron dataset for this well
             to enable multimineral analysis."
```

**What the AI cannot do without confirmation:**
- Execute any workflow
- Write any curve to the database
- Delete or modify any existing data
- Send data outside the local machine

**What the AI can do without confirmation:**
- Scan wells and report compatibility
- Explain why a workflow failed
- Suggest which template to use
- Show what data is present or missing

### 17.11 Revised Phase 2 Build Sequence (D-151)

The original Phase 2 sequence (Bible Part 8) is superseded by this order:

```
TASK-024  Crossplot (seeds Analysis Workspace — fast win, 1 week)
TASK-025  Formation tops (table, CSV import, canvas display lines + labels)
TASK-026  Workflow Engine core
            — Node registry and typed port system
            — React Flow graph canvas with floating window
            — Pixi.js micro-previews inside nodes
            — Topological execution engine
            — Smart Scanner
TASK-027  Built-in computation nodes
            — QC suite (Null Handler, Spike Detector, Range Validator)
            — Vshale (GR Linear + Larionov)
            — Porosity (NPHI-NDEN)
            — Archie Sw
TASK-028  Formation Evaluation template
            — Wires TASK-027 nodes
            — Smart Scanner execution proposal UI
            — Result curves appear in Well Canvas live
TASK-029  Command palette (Cmd+K)
            — Searches wells, curves, nodes, templates, commands
            — AI orchestration: natural language → workflow proposal
TASK-030  AI orchestration layer
            — Intent parsing for workflow commands
            — Accept/Reject/Modify proposal UI
            — Execution logging
TASK-031  Depth Shift node
            — DTW prototype wired as proper workflow node
            — This becomes the Phase 2 demo (D-074)
TASK-032  DLIS loader
TASK-033  ML nodes (Feature Builder, Model Trainer, Model Applier)
```

---

## Part 18: Command Palette (D-152)

### 18.1 Overview

The command palette (Cmd+K) is the universal access point for every function in ClastOS. It replaces menu navigation for power users. It is the entry point for AI orchestration.

Design precedent: Linear (speed), VS Code (depth), Spotlight (simplicity).

### 18.2 Search Scope

Typing in the palette searches across all of these simultaneously:

```
Commands        New Project, Open Project, Export, Settings...
Views           Well Canvas, Analysis, Workflow Builder...
Wells           Searches well names in active project
Curves          Searches curve names across all wells
Workflows       Built-in and saved workflow templates
Nodes           All available workflow nodes by name and type
Formation Tops  Searches formation names
Canvas Templates Saved canvas layouts
```

Results are grouped by type. Top result is executed on Enter.

### 18.3 AI Mode

Typing a natural language phrase (no prefix needed — AI detects intent) routes to the AI orchestration layer:

```
"run formation eval" → workflow proposal
"show me wells with gas" → scan + filter
"what is the average GR in the Brent?" → query
"why is NPHI flat in 15/9-19?" → diagnostic
```

The AI response always appears as a proposal card inside the palette before any action is taken. Never silent execution.

### 18.4 Keyboard Shortcuts Within Palette

```
↑↓         Navigate results
Enter       Execute selected
Tab         Preview selected (opens peek panel)
Escape      Close
Cmd+Enter   Execute with options (opens config if available)
@           Filter to wells only
#           Filter to curves only
>           Filter to commands only
~           Filter to workflow nodes only
```

---

## Part 19: Agent Bar and Reasoning Ghost (D-153)

### 19.1 The Agent Bar

A persistent 40px bar at the bottom of the Well Canvas. Not visible in other views. Contains:

```
[◆ Agent] [────────────────────────────────] [Model: claude-sonnet ▾] [●]
```

- `◆ Agent` button: opens the agent input field
- Text field: natural language input, also shows agent status messages
- Model selector: which AI backend (Claude, GPT, local Ollama)
- Status dot: green=ready, amber=thinking, red=error

### 19.2 The Reasoning Ghost (D-154)

When the agent is processing a task that involves the Well Canvas (e.g. running depth shift, identifying a zone), the Reasoning Ghost activates on the canvas.

**Visual design:**
- A semi-transparent animated overlay appears on the canvas track being analysed
- Color: `rgba(139, 92, 246, 0.15)` — violet tint, never obscures the data
- A thin violet scan line sweeps down the depth axis as the agent reads data
- Depth range being considered is highlighted with a subtle bracket on the depth track
- Agent's current reasoning step shown as a small floating label:
  `"Scanning GR for shale baseline... "`
  `"Identifying pay zone boundaries... "`
  `"Applying depth correction... "`

**The ghost only appears when the agent is actively reading canvas data.**
It disappears when the agent proposes a result or completes.

### 19.3 Accept / Reject / Modify (D-155)

Every agent output appears as a proposal card on the canvas:

```
┌─────────────────────────────────────────┐
│ ◆ Agent Proposal                        │
│                                         │
│ Depth Shift Correction                  │
│ Well: 15/9-19 / MWD ROBR               │
│ Shift: +2.3m at 3,450m                 │
│ Confidence: 0.87                        │
│ Method: DTW peak alignment              │
│                                         │
│ [Accept ✓]  [Modify ✎]  [Reject ✗]    │
└─────────────────────────────────────────┘
```

- **Accept**: executes the action, logs to audit with agent_confidence score
- **Modify**: opens the action parameters for manual adjustment before execution
- **Reject**: dismisses with no action. Agent asks if it should try a different approach.

The agent never acts without this confirmation step. This is non-negotiable (D-053).

---

## Part 20: Updated Decisions Register (D-131 to D-155)

| # | Decision |
|---|---|
| D-123 | "Well Canvas" is the name throughout all code, UI, and documentation. Never "Log Display". |
| D-124 | Well Canvases are persistent documents in canvas_documents table. Views stay mounted via display:none. |
| D-125 | Canvas document model: Canvas → Panels → DepthTrack + Tracks → CurveOnTrack[]. **IMPLEMENTED.** |
| D-126 | Unlimited curves per track. |
| D-127 | Properties Panel: 320px right sidebar, real-time updates, no Apply button. |
| D-128 | Depth Minimap: 8px strip, click=jump, drag=scroll. Deferred. |
| D-129 | Multi-cursor interval measurement: Shift+click locks crosshair, shows Δ depth. Deferred. |
| D-130 | Inline scale editing: click scale number = editable. Double-click = auto-scale. **IMPLEMENTED.** |
| D-131 | formation_tops table defined in Part 3. Imports from CSV by column header matching. |
| D-132 | workflow_instances table: stores graph JSON, scope, template_only flag. |
| D-133 | workflow_executions table: immutable audit trail for every run. |
| D-139 | Three-level scope model specified; enforced only via project-over-seed files and `workflow_instances` columns (canvas scope deferred) |
| D-140 | Binary scope choice specified; no UI yet (deferred) |
| D-141 | Promote/demote specified; no UI yet (deferred) |
| D-142 | Workflow Builder specified as detachable floating window; live app uses workspace tabs (deferred) |
| D-143 | Hybrid rendering: React Flow graph live; Pixi micro-previews inside nodes deferred |
| D-144 | Typed ports specified from PWLS quantity_types; live validator uses structural types (`curve_float`, `scope`, …) |
| D-145 | Node taxonomy specified (~25 nodes); live: Scope, Vshale, PCA, Cluster Analysis + user nodes |
| D-146 | FULL/PARTIAL/SKIP scanner matrix specified; live equivalent is the Scope oracle + readiness card |
| D-147 | Eight built-in workflow templates specified; none seeded yet (deferred) |
| D-148 | Execution-as-proposal specified; live equivalent is the agent deferred-approval queue (workflow-run proposal unverified) |
| D-149 | Node visual design: React Flow layout + Pixi.js micro-preview + typed port dots + category header colors. |
| D-150 | Command palette specified as AI entry point; live substitute is slash commands (deferred) |
| D-151 | Revised Phase 2 build sequence: Crossplot → Formation Tops → Workflow Engine → Nodes → Formation Eval → Command Palette → AI → Depth Shift → DLIS → ML. |
| D-152 | Command palette searches: commands, views, wells, curves, workflows, nodes, tops, templates simultaneously. |
| D-153 | Agent Bar specified; live surface is the right-dock panel with approval cards (bar + scan-line Ghost deferred) |
| D-154 | Reasoning Ghost: semi-transparent violet overlay on canvas while agent reads data. Scan line animation. Disappears on proposal. |
| D-155 | Every agent output is a proposal card with Accept/Reject/Modify. Agent never acts without confirmation. |


---

## Part 21: Crossplot Engine (Sessions 016–020)

### 21.1 Architecture Philosophy

The crossplot is a standalone analytical instrument. It does not require the Well Canvas to be open or visible. It operates in three modes:

**Mode 1 — Standalone (default):** Crossplot fills the full Analysis Workspace. No Well Canvas required. This is the primary use case.

**Mode 2 — Docked Split (user opt-in):** User explicitly activates "Link to Canvas." Split layout with draggable divider. Linked views become available.

**Mode 3 — Floating Window:** User clicks ↗ in bottom bar. Independent OS-level window. Can live on second monitor.

The linked views connection is an opt-in enhancement, never assumed or automatic.

### 21.2 Rendering Architecture (D-173 to D-177 — deferred North Star)

Live crossplots render with Pixi sprites, not the pipeline below. What
shipped from this program: 0.01m nearest-neighbor depth matching (D-157),
configurable filter opacity defaulting to 15% (D-167), core overlay toggle
with diamonds (D-189), Pickett physics controls (D-169), and the `hasY2`
flag toward dual-axis (D-188, partial).

GPU-only rendering. No downsampling. No point limit. Every data point uploaded to GPU.

- **D-173:** Apache Arrow IPC for data transfer. Python backend serializes curve arrays as Arrow buffers. Zero-copy to WebGL. Eliminates JSON overhead for datasets > 100k points.
- **D-174:** GPU picking via off-screen ID framebuffer (FBO). Each point renders its index as a color to an off-screen buffer. Hover/click reads that pixel. Exact hit detection at < 16ms regardless of point count.
- **D-175:** Well color lookup via GPU texture. 256-entry RGBA texture. aWellId uint32 indexes into texture. Color change = uniform update, no buffer re-upload.
- **D-176:** Seven-pass rendering pipeline: (0) ID buffer, (1) formation bands, (2) reference lines, (3) data points, (4) selection highlight, (5) axes/labels, (6) UI overlays. Order is mandatory.
- **D-177:** Dynamic density compensation. Point opacity = clamp(log(zoom+1)/log(max_zoom+1), 0.05, 1.0). Replaces all hardcoded alpha values for scatter points.

### 21.3 Performance SLAs (D-182)

**D-182:** These are hard requirements, not targets. CI tests must verify on reference hardware:

| Operation | Requirement |
|---|---|
| Initial render (5M points) | < 2 seconds |
| Axis/parameter change | < 16ms (one frame) |
| Filter application | < 100ms |
| Hover response | < 16ms |
| Lasso/facies picker | < 50ms |
| Color mode switch | < 16ms |
| Well addition | < 500ms |

### 21.4 Plot Types (D-178 to D-180)

- **D-178:** SPLOM (Scatter Plot Matrix) is a first-class plot type. N×N grid of all pairwise crossplots. Synchronized selection across all cells.
- **D-179:** Porosity-Permeability plot is a first-class plot type with FZI (Flow Zone Indicator) lines and facies-specific trends.
- **D-180:** Vp/Vs vs Acoustic Impedance and λρ vs μρ (Goodway) are first-class rock physics plot types. Templates in registry.

All crossplot templates follow the registry pattern — one file per template, auto-discovered.

### 21.5 Multi-Well Color System (D-181, D-183)

- **D-181:** Per-point formation and facies stored as GPU buffer attributes (aFormation uint16, aFacie uint8). Color by formation/facies = shader uniform change, no buffer re-upload.
- **D-183:** Crossplot color is a semantic classification, not well identity. Color modes: well, formation, fluid_class, rock_type, cluster, attribute. A classification maps (well_id, depth) → class_id → color. Saved at project or global scope. T-SNE used as dimensionality reduction before clustering, not as a coloring method itself.

### 21.6 Depth Matching (D-157)

**D-157:** Crossplot depth matching uses nearest-neighbor within configurable tolerance (default 0.01m). Exact depth inner join discarded — scientifically incorrect for curves with mismatched sampling rates (e.g. RHOB at 0.1524m vs NPHI at 0.15m).

### 21.7 Filter System (D-167, D-168)

- **D-167:** Filter opacity is user-configurable per filter and globally. Options: hide completely (0%) OR dim at N% (default 15%, range 0–50%).
- **D-168:** Filter presets saved at project or global scope. Export/import as JSON for team sharing.

Filter types: depth_range, curve_expression, formation_zone, cluster, well, bad_hole.

Bad hole filter (new built-in type): uses CALI minus BitSize threshold, auto-detects caliper curve via PWLS, default threshold 2 inches.

### 21.8 Trendlines (D-171)

**D-171:** Trendline export has two modes:
1. Save equation as reusable preset — applicable to any well via Workflow Engine
2. Save as synthetic curve written to specific well (curve_type=synthetic, parent_curve_id set)

Saturation Height Function is a petrophysical trendline type supporting: J-function, Brooks-Corey, Lambda parameterizations. All parameters user-editable with live canvas update. Available only when axes are appropriate (porosity + saturation or height).

### 21.9 Dual Y-Axis (D-188)

**D-188:** All crossplot types support a second Y axis (Y2) on the right side of the canvas. Y1 and Y2 are independent curve assignments with independent scales. Primary use case: saturation height modeling (X=porosity, Y1=Sw, Y2=height above FWL). Grid lines follow Y1. Y2 tick marks on right edge only.

### 21.10 Lasso → Facies Picker Rename (D-190 adjacent)

The freehand polygon selection tool is called "Facies Picker" throughout all UI and documentation. Never "lasso" or "lasso mode." The name communicates the purpose (picking facies) not the gesture.

### 21.11 Core Data Overlay (D-189)

**D-189:** Core data overlay in crossplot activated via explicit toggle in Datasets panel. Core curve values resolved via PWLS same as log curves. Core points rendered as diamonds (not circles), slightly larger (5px vs 3px). Depth tolerance user-configurable, default ±0.5m, shown inline next to toggle. Core points participate in all filter and classification systems equally with log points.

---

## Part 22: Well Similarity Search (Session 020 — unimplemented)

Status: T-SNE embedding, fingerprint vectors, anomaly fingerprints, and
classification well groups do not exist in the product. (Unrelated:
`wellGroups` in the canvas engine means multi-well depth-track grouping.)

### 22.1 Architecture

Well Similarity Search is a first-class Analysis sub-view. Operates at well level — each well represented by a fingerprint vector of crossplot statistics. T-SNE embeds wells in 2D by fingerprint similarity. Reference well anchors the search space.

- **D-184:** Well Similarity Search sub-view. Well-level operation, not point-level. Each well = fingerprint vector. T-SNE embeds wells in 2D.
- **D-185:** Crossplot fingerprints = statistical descriptors: mean, std, correlation, skew, cloud separation from reference line, eigenellipse elongation and orientation angle. Computed per well per formation interval.
- **D-186:** Built-in anomaly fingerprints ship with ClastOS: gas_effect, bad_hole, tight_carbonate, fractured_zone, washed_out_shale. User can define custom fingerprints by selecting a reference well + interval as template.
- **D-187:** Well groups are named subsets of wells with a shared classification. Saved at project scope. Used by: Smart Scanner (workflow targeting), crossplot color modes, correlation panels, and export filters.

### 22.2 Applications

**Pattern transfer:** User selects a key well with a known signature (e.g. gas effect in cored well). System computes fingerprints for all wells in the project and ranks them by similarity. User gets a ranked list with similarity scores and can create a well group from the top matches.

**Anomaly search:** User selects a built-in anomaly fingerprint (bad_hole, gas_effect, etc.). System identifies all wells matching that anomaly signature. Supports editing — find all bad hole wells before running formation evaluation.

---

## Part 23: UI Customization (Session 020)

### 23.1 Point Appearance Controls (D-190)

**D-190:** Point appearance (shape, size, opacity, border) is user-configurable in the crossplot Display panel.

Defaults: circle, 3px, 60% opacity, no border.
Core data default: diamond (overrides circle when Overlay Core Data enabled, but user can override).
Filtered points opacity: configurable 0–50%, default 15%. 0% = hide completely.

Point shape options: Circle, Diamond, Square, Triangle, Cross, X mark.

### 23.2 Canvas Color Themes (D-191)

**D-191:** Canvas color themes. A theme is a named palette mapping curve types, classifications, and UI elements to hex colors. Theme applies simultaneously to Well Canvas log tracks and all crossplots.

Built-in themes:
- **Dark (default):** Background #0F1117, classic petrophysics palette
- **Dark High Contrast:** Higher saturation, for projectors and presentations
- **Dark Deuteranopia:** Color-blind safe, replaces red/green with blue/orange
- **Dark Tritanopia:** Color-blind safe, blue-yellow safe palette
- **North Sea conventions:** Statoil/Equinor standard color scheme
- **Gulf of Mexico conventions:** Common GOM service company palette
- **Print/Light:** White background for PDF export (Phase 3)
- **Custom:** User-created, saved at project or global scope (D-140)

agentPurple (#8B5CF6) is locked across all themes. Never changes.

Theme scope follows D-140: save to this project OR save to all projects.

---

## Part 24: Linked Views Architecture (Session 020)

### 24.1 Shared Selection State (D-165 extended)

A shared selection state exists in appStore:

```typescript
selectedDepths: number[]
selectedWellId: string | null
selectionSource: 'crossplot' | 'canvas' | 'agent' | null
selectionColor: string  // from active theme
```

All views subscribe. Selection in any view propagates to all views.

**Crossplot → Well Canvas:** Selecting points on crossplot sets selectedDepths. Well Canvas draws a semi-transparent horizontal band (25% opacity) across ALL tracks at that depth range. Band color matches theme.selection. Band renders behind curve lines — never obscures data.

**Well Canvas → Crossplot:** Selecting a depth range on Well Canvas dims crossplot points outside that range (filtered points opacity applies).

Phase 3 delivers full bidirectional linking. The data model is locked now.

### 24.2 Selection Insight Panel

When selectedDepths is non-empty and selectionSource = 'crossplot', a Selection Insight panel appears anchored to the bottom-right corner of the crossplot canvas:

- Point count and depth range
- Statistics per axis curve (avg, range, unit)
- Agent classification line (conditional — only when agent is active)
- Actions: Name as rock type / Go to depth / Export
- Quick action: Run formation evaluation on selection

Agent classification box: background #1A0E2E, border #8B5CF6.
Run formation evaluation button: background #059669 (green), full width.

---

## Part 25: Updated Decisions Register (D-156 to D-191)

| # | Decision |
|---|---|
| D-156 | Resizable panel layout with persistence in electron-store. Built-in presets: Single Display, Dual Display, Compact, Review Mode. |
| D-157 | Crossplot depth matching: nearest-neighbor within configurable tolerance (default 0.01m). Exact inner join is scientifically incorrect for mismatched sampling rates. |
| D-158 | Multi-well color: attribute-based. Per-well color limited to 8 wells. Above 8: force attribute coloring with warning. |
| D-159 | GPU density heatmap mode. Auto-activates above 100k points or explicit toggle. Shader-based aggregation, not CPU downsampling. |
| D-160 | Lasso-to-log (Facies Picker) workflow. Freehand polygon selection on crossplot emits selected depths to Well Canvas. Can write binary flag curve. |
| D-161 | Eigenellipse overlay. Covariance ellipses (1σ, 2σ) per cluster/filter group. |
| D-162 | Bad hole filter built-in type. CALI minus BitSize threshold. Auto-detects caliper via PWLS. Default 2 inches. |
| D-163 | Core vs log crossplot. Core points rendered as diamonds, larger size. Resolves via PWLS same as log. |
| D-164 | Parametric reference lines in chart templates. type: linear / parametric / mixing. |
| D-165 | Linked views architecture. selectedDepths[] and selectedWellId in appStore. Phase 3 full implementation, data model locked now. |
| D-166 | Rock typing as first-class output curve. Integer curve (curve_type=interpreted). Methods: manual lasso, KMeans, DBSCAN, GMM, supervised. |
| D-167 | Filter opacity configurable per filter and globally. 0% = hide. 1–50% = dim. Default 15%. |
| D-168 | Filter presets saved at project or global scope. Export/import as JSON. |
| D-169 | Pickett Plot is a dedicated Analysis sub-view with full physics controls (Rw, a, m, n editable). |
| D-170 | Pickett saturation exponent n always user-editable. Default=2. a and m also exposed. |
| D-171 | Trendline export: (1) save equation as reusable preset, (2) save as synthetic curve to specific well. |
| D-172 | No limit on wells per crossplot. Above 50 wells: auto-warn, force attribute-based coloring. |
| D-173 | Apache Arrow IPC for crossplot data transfer. Zero-copy Python → WebGL. |
| D-174 | GPU picking via off-screen ID FBO. Exact hit detection < 16ms regardless of point count. |
| D-175 | Well colors via 256-entry GPU texture. Color change = uniform update, no buffer re-upload. |
| D-176 | Seven-pass rendering pipeline. Order is mandatory: ID buffer, formation bands, reference lines, data points, selection highlight, axes, UI overlays. |
| D-177 | Dynamic density compensation: opacity = clamp(log(zoom+1)/log(max_zoom+1), 0.05, 1.0). |
| D-178 | SPLOM (Scatter Plot Matrix) is a first-class plot type. Synchronized selection across all cells. |
| D-179 | Porosity-Permeability plot is a first-class plot type with FZI lines. |
| D-180 | Vp/Vs vs AI and λρ vs μρ (Goodway) are first-class rock physics plot types. |
| D-181 | Formation and facies stored as GPU buffer attributes per point. Color change = shader uniform only. |
| D-182 | Performance SLAs are hard requirements. Verified by CI tests on reference hardware. |
| D-183 | Color is semantic classification, not well identity. Modes: well, formation, fluid_class, rock_type, cluster, attribute. T-SNE used for dimensionality reduction before clustering. |
| D-184 | Well Similarity Search sub-view. Well-level T-SNE embedding by crossplot fingerprint. |
| D-185 | Crossplot fingerprints: mean, std, correlation, skew, cloud separation, eigenellipse metrics. Per well per formation interval. |
| D-186 | Built-in anomaly fingerprints: gas_effect, bad_hole, tight_carbonate, fractured_zone, washed_out_shale. User can define custom. |
| D-187 | Well groups: named subsets of wells with shared classification. Used by Smart Scanner, crossplot color, correlation panels, export filters. |
| D-188 | Dual Y-axis on all crossplot types. Primary use case: saturation height modeling. Saturation Height Function trendline type (J-function, Brooks-Corey, Lambda). |
| D-189 | Core data overlay: explicit toggle, diamonds rendering, ±0.5m depth tolerance, participates in all filters and classifications. |
| D-190 | Point appearance user-configurable: shape (circle/diamond/square/triangle/cross/x), size, opacity, border. Filtered points opacity 0–50%, default 15%. |
| D-191 | Canvas color themes. Built-in: Dark, Dark High Contrast, Deuteranopia, Tritanopia, North Sea, Gulf of Mexico, Print/Light (Phase 3). agentPurple #8B5CF6 locked across all themes. |
| D-192 | `vault_files.project_id`: stamped on write, backfilled on project open. Linked rows take the well's project; unlinked rows take the sole project; ambiguous rows stay NULL. |
| D-193 | Background canvas persistence never retries non-retryable (4xx) errors; a backend that lost its session heals exactly once via project re-open, then stops. |
| D-194 | Closing a project clears the in-memory session: API route and agent tool both reset active project before reinitializing. |
| D-195 | `ontology.views.inventory_wells` is the canonical project-scoped well tree; the legacy unscoped query and its shadow module are removed. |
| D-196 | NPHI seed must carry `reversed=True` per D-120 (gap: seed stores forward scale; one-row fix pending). |
| D-197 | Zone datasets/slots require soft deletion (gap: hard-deleted, no `is_active`; new zone work must not extend hard deletion). |

