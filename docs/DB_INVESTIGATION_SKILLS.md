# Database-Investigation Skills

How the ClastOS agent investigates a new external database (a folder of
well-data files) and loads it into a project — in small skills, not one
monolith. Distilled from the Volve PINN pipeline in `Side_projects/PINN`
(`CODEX_AGENT` two-tree inventory, `FX_AGENT` coverage builder,
`PI_AGENT` handoff catalog).

## The skill catalog

Four tracks. Each skill does one stage and names its handoff.

### Track 1 — Recon (read-only, always first)

| Skill | Goal | Needs | Skip when |
|---|---|---|---|
| `db-recon` | Map the archive: extension histogram, sizes, layout sketch, two-tree detection | — | A current file inventory exists |
| `db-dedup` | Hash duplicates, keep a hash cache, name the canonical member per group | `db-recon` | Archive is known unique-only |
| `db-reconcile-trees` | Pair files across two layouts, verdict per pair, canonical source per path | `db-recon` | Single folder layout |

### Track 2 — Inventory (pick by format availability)

| Skill | Goal | Needs | Skip when |
|---|---|---|---|
| `las-headers` | Parse LAS headers via `analyze_las` (vault copy first); flag non-standard | `db-recon` | No LAS files |
| `curve-inventory` | One row per curve: family via `resolve_columns`, units, null, depth range, pct valid, usable flag | `las-headers` | No LAS and no staged tabular curves |
| `dlis-channels` | Catalog DLIS channels into the same families; DLIS-only depth ranges | `db-recon` | No DLIS/LIS files |
| `tabular-inventory` | Catalog CSV/XLSX (core, CPI, pressure, mudlog); classify tables, flag interpreted columns | `db-recon` | No tabular data |

### Track 3 — Readiness

| Skill | Goal | Needs | Skip when |
|---|---|---|---|
| `coverage-matrix` | Well-by-family matrix, 0–100% completeness per target use, per-well blockers | `curve-inventory` | A current coverage matrix exists |
| `load-manifest` | One canonical file per path with P1/P2/P3 priorities plus an exceptions list | `coverage-matrix` | A current manifest exists |
| `interp-context` | Tops, mudlogs, zonation, coordinates, and the numbered caveat list | `coverage-matrix` | No interpretation context in the archive |

### Track 4 — Handoff

| Skill | Goal | Needs | Skip when |
|---|---|---|---|
| `catalog-publish` | Write `catalog.json`: entry points, conventions, caveats, rebuild commands | `load-manifest` | A current catalog exists |
| `load-to-clastos` | Drive the ClastOS import pipeline per manifest file (vault → analyze → resolve → commit). The only skill that writes to the project | `load-manifest`, `catalog-publish` | Manifest scope already committed |

## Scenario map (data availability)

- **A — raw unknown archive:** recon track in order, then all of inventory, then readiness, then handoff.
- **B — LAS only:** skip `dlis-channels`; `curve-inventory` covers everything.
- **C — DLIS only:** skip `las-headers` and LAS-side `curve-inventory`; `dlis-channels` feeds `coverage-matrix` directly.
- **D — tabular only (core/CPI/pressure):** `tabular-inventory` → `interp-context` → manifest as P2 → `load-to-clastos`.
- **E — already inventoried (`catalog.json` exists):** verify the catalog is current; start at `load-manifest`.
- **F — single well:** same chain, reconciliation and matrix collapse to one row — still run them, they are cheap.

The agent picks the entry skill from `skip_when` clauses: first skill whose
`skip_when` is false starts the chain; `needs`/`next` order the rest.

## Execution rules
1. Read-only until `load-to-clastos`. No earlier skill writes to the project database.
2. No silent drops. Anything excluded from the manifest lands in the exceptions list with a reason.
3. The catalog is the contract. If a future session needs something unreachable from `catalog.json`, extend the catalog instead of working around it.
4. Caveats ship as data inside the catalog, never as chat-only warnings.
5. Alias learning and import commits stay approval-gated per the existing import pipeline.

## The project skill folder

Skills live as plain Markdown in `<project>/Skills/*.skill.md` — visible in
any file browser, editable in any text editor, portable by folder copy like
the rest of the project folder.

Seed skills ship with the app in `backend/services/skills/seed/`.
Discovery merges both roots with project-over-seed precedence by skill id
(same pattern as user nodes: `CLASTOS_USER_NODE_LIBRARY` ⇄ project
`UserNodes/`):

| Root | Path | Override |
|---|---|---|
| seed | `backend/services/skills/seed/` (or `$CLASTOS_SKILL_LIBRARY`) | base |
| project | `<project>/Skills/` | wins on id match |

To customize: copy a seed file into the project `Skills/` folder and edit
it, or add a new `*.skill.md`. No registry edit, no restart contract beyond
re-listing.

### Frontmatter reference

Keep frontmatter to flat `key: value` lines; lists as `[a, b]` or `- item`
continuation lines. No YAML dependency by design.

```markdown
---
id: my-skill
name: Human-readable name
track: recon | inventory | readiness | handoff | general
needs: [db-recon]
skip_when: When this skill has nothing to do.
uses_tools: [analyze_las, resolve_columns]
next: [curve-inventory]
---

# Playbook body for the agent...
```

Fields: `needs` (run first), `skip_when` (entry routing), `uses_tools`
(existing agent tools the playbook may call), `next` (handoff).

## Agent wiring

- Tools: `list_skills` (id, name, track, needs, skip_when, next, scope),
  `get_skill` (full playbook). Read-only, in the `data` and `chat` domains.
- Prompt rule: new-database work starts at `list_skills` and follows one
  playbook at a time.
- Slash palette: every skill appears as `/skill <id>` (see
  `backend/agent/slash_index.py`).

## SOPs steer skills

An SOP is the steering wheel: one evaluation run, several skills, one
order. Any SOP may declare an ordered `allowed_skills` array next to
`allowed_nodes`. Preview resolves each skill and validates the chain —
unknown skill, a `needs` entry missing from the SOP, or a need listed after
its dependent all block with a plain-English message. Execute runs node
steps as before and returns each skill step as a `guidance` result the
agent works through via `get_skill`. Preview emits node steps first, then
skill steps.

### Easy SOP format

SOPs are Markdown too: `<project>/UserSOPs/*.sop.md` with frontmatter.
Seed SOPs ship in `backend/services/sops/seed/` (`$CLASTOS_SOP_LIBRARY`
overrides); project wins on id match, and within one folder `*.sop.json`
wins over `*.sop.md` on id clash.

```markdown
---
id: new-field-intake
aliases: [/new field, /intake]
intent: investigate_new_database
allowed_skills: [db-recon, db-dedup, ..., load-to-clastos]
---

# New field intake
Runbook notes for the human and the agent...
```

Markdown SOPs cover the flat fields (`id`, `aliases`, `intent`,
`allowed_nodes`, `allowed_skills`) plus freeform notes. Structured
`scope_policy`, `parameter_policy`, and `visual_outputs` stay JSON-only:
if a steering SOP grows computation stages with policies, author it as
`*.sop.json` (both formats can mix `allowed_nodes` and `allowed_skills`).

The shipped `new-field-intake` seed SOP chains all twelve investigation
skills in order — copy it into a project's `UserSOPs/` folder and trim
stages to fit the archive at hand.

## Big archives run themselves

For GB-scale archives, open a dedicated thread and run
`/big-archive-intake`. The agent pages `scan_archive` to exhaustion,
hashes in batches (`hash_archive_files`, full MD5 under 50 MB per file,
head/tail sample above, digests cached under project `metadata/`), and
sweeps LAS headers in batches of 25 (`sweep_las_headers`) — then continues
down the skill chain to the manifest and load. DLIS files scope per well
(`inventory_dlis_holdings`), preview per frame (`analyze_dlis`), and commit
through `commit_log` like LAS. The user supplies only the
archive path and scoping answers; no user-run scripts, no pasted listings.

## Committed inventory rollups

Every committed log curve carries `family` (PWLS-anchored, see
`backend/services/curve_family.py`: mnemonic → `pwls_curve_aliases` →
property → parent walk → first map hit; explicit overrides only for
PWLS's own bad entries such as LLD → ratio) plus `valid_count` /
`total_count` (quality flag ≠ missing). Stamped synchronously at commit
(LAS, DLIS, workflow outputs — the values are already in hand);
pre-existing rows backfill in background after loading
(`services/coverage_backfill.py`, bounded batches, daemon thread).
Coverage views stay one `GROUP BY` with no `curve_data` scan.

## Follow-ups (not built)

- Read-only Settings section listing discovered skills, mirroring
  `UserNodesSection`.
- `GET /skills` API endpoints if a frontend surface needs them.
