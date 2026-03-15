# ClastOS — Phase 1 Build Tasks
**Goal:** App opens, creates a project, loads a LAS file, displays GR curve.

This file tracks all Phase 1 tasks. Each task is designed to be assigned
to a single agent session in either Codex or Antigravity.

Tasks are ordered by dependency. Complete them in sequence.

---

## Tier 0: Foundation (do these first, in order)

### TASK-001: Project scaffold
Tool: Antigravity (interactive setup)
Description: Initialize the Electron + React + TypeScript project with the
correct folder structure from AGENTS.md. Install all dependencies.
Configure TypeScript strict mode. Set up Tailwind and shadcn/ui.
Verify the app window opens with a blank dark screen (#0F1117 background).
Done when: `npm start` opens an Electron window with correct background color.

### TASK-002: Python backend scaffold
Tool: Codex (well-scoped, no UI)
Description: Create the Python FastAPI backend in /backend/.
Set up the folder structure from AGENTS.md.
Create a health check endpoint at GET /health that returns {"status": "ok"}.
Set up DuckDB connection management — a single connection pool per project.
Done when: `uvicorn main:app` starts without errors and /health returns 200.

### TASK-003: Electron-Python bridge
Tool: Codex
Description: Wire the Electron main process to start and stop the Python
backend as a child process. The frontend communicates with Python via
local HTTP (localhost, random available port). The port is passed to the
renderer via Electron IPC. On app close, Python process is terminated cleanly.
Done when: React component can call GET /health and display "Backend connected".

---

## Tier 1: Data Foundation

### TASK-004: DuckDB schema initialization
Tool: Codex
Description: Implement the full database schema from ProductBible.md Part 3.
All 15 tables. All columns. All constraints. All indexes.
On first project open, create the schema. On subsequent opens, verify it.
Done when: All tables exist with correct columns. Unit tests pass for each table.
Reference: ProductBible.md sections 3.2 (all table definitions)

Critical rules:
- projects.unit_system is 'ft' or 'm' — required field, no default
- curve_data has 7 columns: curve_id, depth, depth_original, value,
  value_original, unit_original, quality_flag
- deviation_survey_data includes md_original, tvd_original, unit_original
- null_value_registry must be seeded with all builtin null values on creation
- curve_type_ranges must be seeded with all builtin ranges on creation
- audit_log: enforce append-only at DB level — no UPDATE or DELETE triggers
- All IDs are UUIDs — no integer auto-increment anywhere
- depth_gaps table for missing intervals — no phantom nulls in curve_data

### TASK-005: Users table and authentication
Tool: Codex
Description: Implement OS username detection (D-090 from ProductBible).
On app start, read the OS username and machine name.
Create a user record in the users table if one doesn't exist for this machine.
Assign "admin" role by default for the first user on a new project.
Done when: User is auto-detected and stored. user_id is available app-wide.

### TASK-006: Project creation flow
Tool: Antigravity (has UI component)
Description: Implement the New Project setup panel from ProductBible Part 7.3.
Four fields: project name, location (file picker), coordinate system (searchable
dropdown with EPSG codes), unit system (feet/meters toggle — sets projects.unit_system).
On submit: create the project folder structure, initialize project.duckdb,
create the projects record, write project.lock.
Done when: User fills in four fields, clicks Create, and the project folder
exists with correct structure.

### TASK-007: File lock system
Tool: Codex
Description: Implement D-086 and D-087 from ProductBible.
On project open: check for project.lock. If it exists and heartbeat is
less than 5 minutes old, offer read-only mode. If stale (>5 min), take ownership.
On project open (write mode): write project.lock with user_id, username,
machine_name, opened_at, last_heartbeat.
Heartbeat: update last_heartbeat every 60 seconds.
On project close: delete project.lock.
Done when: Two simulated users demonstrate correct lock behavior.

---

## Tier 2: Data Loading

### TASK-008: Vault implementation
Tool: Codex
Description: Implement the immutable Vault (Layer 1 of architecture).
When a file is loaded: copy it byte-for-byte to /vault/ with a UUID filename.
Compute SHA-256 checksum. Write a vault_files record.
Never modify a vault file after writing.
Done when: File is copied, checksum computed, vault_files record created.
Unit test: verify checksum matches after copy.

### TASK-009: LAS 1.2/2.0 parser
Tool: Codex
Description: Implement a LAS 1.2 and 2.0 file parser.
Must handle: standard headers, curve sections, data sections, null values,
common unit variations, non-standard but common mnemonics.
Output: a structured object with well metadata, curve definitions, and data arrays.
Use the aliases table (seeded from PWLS — D-107) to auto-map non-standard
mnemonics to standard ones. Every matched mnemonic should record the
pwls_property_id and pwls_tool_class from the matched alias entry.
Run the five-step null resolution pipeline on every curve during parsing.
Done when: Parser correctly reads 10 test LAS files including edge cases.
Test files should include: minimal LAS, LAS with missing optional sections,
LAS with non-standard units, LAS with null values, LAS with non-standard mnemonics.

### TASK-010: Loading pipeline (States 1-5)
Tool: Antigravity (has significant UI)
Description: Implement the five-state loading pipeline from ProductBible Part 4.
The loading panel slides up from the bottom of the canvas (not a modal).
Each state (RECEIVED, ANALYZED, CONFIRMED, COMMITTED, INDEXED) has
distinct visual treatment. Nothing writes to DuckDB until CONFIRMED.
Done when: Drop a LAS file, watch it progress through all 5 states,
confirm, and see the well appear in the database.

---

## Tier 3: Display

### TASK-011: Application shell
Tool: Antigravity
Description: Implement the full application shell from ProductBible Part 7.
Global toolbar (4 items only), side panel (5 tabs, collapsed by default),
status bar (cursor depth, zoom, well count, agent activity).
The five views (Project Home, Well Canvas, Analysis, Workflow, Settings)
accessible by Cmd+1 through Cmd+5.
Done when: All five views exist (can be empty), keyboard shortcuts work,
side panel collapses and expands correctly.

### TASK-012: Welcome screen and first launch
Tool: Antigravity
Description: Implement the welcome screen from ProductBible Part 7.3.
Show when no recent project exists. Four options:
New Project, Open Project, Sample Data, Demo.
Auto-load last project on subsequent launches (skip welcome screen).
Done when: First launch shows welcome. Subsequent launches auto-load project.

### TASK-013: Project Home view
Tool: Antigravity
Description: Implement the Project Home view (View 1, Cmd+1).
Scrollable grid of well cards. Each card: well name, total depth,
curve count, last modified, miniature depth thumbnail.
Empty state: "No wells yet. Drop LAS files anywhere to get started."
Done when: Loaded wells appear as cards. Empty state shown when no wells.

### TASK-014: Depth track (Pixi.js)
Tool: Antigravity
Description: Implement the depth track using Pixi.js.
This is the leftmost track in every panel. Cannot be deleted or moved.
Shows depth values in JetBrains Mono at regular intervals.
Depth values update correctly as the user scrolls and zooms.
Uses meters internally, displays in user's chosen unit preference.
Done when: Depth track renders, scrolls, and zooms correctly at 60fps.

### TASK-015: Curve track (Pixi.js)
Tool: Antigravity
Description: Implement a single curve track using Pixi.js.
Shows one curve (GR first) plotted against a linear scale.
Track header shows: curve name, unit, scale min/max, live value at cursor.
Live value updates as mouse cursor moves over the display.
Scale auto-sets to min/max of visible depth range.
Done when: GR curve from a loaded LAS file renders correctly.
The live cursor reading works. Scroll and zoom work at 60fps.

---

## Phase 1 Complete When:
- [ ] TASK-001 through TASK-015 all done
- [ ] App opens cleanly with no console errors
- [ ] User can create a new project
- [ ] User can drop a LAS file and load it
- [ ] GR curve is visible in a depth-indexed display
- [ ] Scroll, zoom, and live cursor reading work
- [ ] All unit tests pass

---

## Task Assignment Guide

**Assign to Codex (async, cloud):**
- TASK-002: Python backend scaffold
- TASK-003: Electron-Python bridge
- TASK-004: DuckDB schema
- TASK-005: Users and auth
- TASK-007: File lock system
- TASK-008: Vault implementation
- TASK-009: LAS parser

**Work in Antigravity (interactive, visual):**
- TASK-001: Project scaffold
- TASK-006: Project creation flow (UI)
- TASK-010: Loading pipeline (UI-heavy)
- TASK-011: Application shell
- TASK-012: Welcome screen
- TASK-013: Project Home view
- TASK-014: Depth track canvas
- TASK-015: Curve track canvas
