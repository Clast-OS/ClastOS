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
- All depth values stored in meters internally. Always. No exceptions.
- Never allow curves to attach directly to wells — they must go through datasets.
- The curve_data table has exactly four columns: curve_id, depth, value, quality_flag.
  Do not add columns without explicit instruction.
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
