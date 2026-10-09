# START HERE

Orientation for coding agents and new contributors. One page, no hunting.

## Read in this order

1. **`AGENTS.md`** — binding rules. Read fully before editing anything.
2. This file — where things live.
3. **One generated index**, picked by task:

| Your task | Read |
| --- | --- |
| Call or change an HTTP endpoint | [`docs/codemap/api-routes.md`](codemap/api-routes.md) |
| Add or change an agent tool | [`docs/TOOLS.md`](TOOLS.md) |
| Find the test that covers something | [`docs/TESTS.md`](TESTS.md) |
| Change product behavior or data model | [`docs/ProductBible.md`](ProductBible.md) |
| Anything structural | [`docs/CODEMAP.md`](CODEMAP.md) (TOC at the top) |

The three generated files are produced from the live registry/codebase and must
never be hand-edited. Refresh with `npm run docs:generate`.

## Backend map (`backend/`)

| Directory | Owns |
| --- | --- |
| `api/` | FastAPI request validation and route glue. Routers wired in `api/registry.py` (`ROUTERS`) — add there, never in `main.py`. |
| `services/` | Business logic and project/database orchestration |
| `petrophysics/` | Pure scientific computation. No FastAPI, no project IO, no DB imports. |
| `database/` | Schema, connection helpers, per-table modules under `tables/`, project entity helpers under `project_entities/` |
| `ontology/` | Project-scoped object/link/search facade + `views.inventory_wells`. **Project-scoped reads go through here.** |
| `workflow/` | Workflow contracts, manifest, validation, execution, node runtime |
| `agent/` | Chat loop, approvals, providers, tool runtime, thread state |
| `loaders/` | LAS/DLIS import and parsing |
| `vault/` | File-vault read/write and audit |
| `config/` | Runtime configuration |
| `tests/` | Backend test suite (`test_*.py`) |
| `scripts/` | Generator and maintenance scripts |

Dependency direction: `api/` → `services/` → `database/` + `petrophysics/`.
Never import FastAPI types into `services/`. Never import DB or FastAPI into
`petrophysics/`.

## Renderer map (`src/renderer/`)

Feature-per-directory under `features/`:

`agent`, `app`, `canvas`, `canvas-1.0`, `canvas-engine`, `crossplot`,
`data-coverage`, `histogram`, `import-wizard`, `inventory-intent`, `loading`,
`project-browser`, `user-nodes`, `wellCanvas`, `workflow`

Shared code lives in `shared/` (stores, events, common types),
`stores/` (cross-feature slices), and `components/` + `views/` (still live —
do not migrate away from them casually).

`DesignerUX/` is a separate Vite sandbox. Treat it as prototype/UX exploration
unless a task explicitly says to promote changes into the Electron app.

## The three rules that trip people up

1. **Curves attach to wells through datasets only.** Never directly.
2. **Project-scoped reads go through `backend/ontology/`.** No new unscoped
   `SELECT … FROM wells`. If you only have a connection, resolve the project
   with `ontology.resolve_project_id`.
3. **`docs/CODEMAP.md` is a pointer, not the source of truth.** If it disagrees
   with the code, the code wins — and fix the doc in the same change
   (`npm run docs:check` will catch you otherwise).

## Validate before handing off

```bash
npm run typecheck        # required for any frontend change
npm run lint
npm run test:frontend    # relevant vitest files
npm run test:backend     # relevant pytest files
npm run test:full        # broad cross-stack or persistence changes
npm run docs:check       # doc path references still resolve
```

`npm run docs:check` runs on commit via lint-staged. A broken path reference in
`AGENTS.md` or `docs/*.md` fails the commit.

## When you find a stale doc

Fix it in the same change and, where possible, replace the hand-maintained text
with something generated. Every hand-maintained table in this repo has drifted
at least once; the three generated files exist so that class of problem cannot
come back.