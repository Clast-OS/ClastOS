# External Agent Workspace (MCP)

Talk to the running ClastOS app from a terminal harness such as the Pi CLI.
The in-app chat panel stays the primary surface with approvals; the terminal
reads project data and proposes changes, while every decision happens in
place on the canvas.

## Prerequisites

- ClastOS app running (the backend must be up; the workspace attaches, never boots).
- Pi 1.0+ (`pi --version`) with MCP support.
- Python `mcp>=1.9,<2` package (in `backend/requirements.txt`).

## Setup (once)

Point pi at the bundled stdio bridge. The bridge resolves the backend's
per-launch port from `~/.clastos/backend.port` (written by Electron on every
backend start/restart, removed on stop) and verifies `/health`, so this
config never changes:

```jsonc
// ~/.pi/agent/mcp.json
{ "mcpServers": { "clastos": {
  "command": "/path/to/python3",
  "args": ["/path/to/ClastOS/backend/mcp_bridge.py"],
  "description": "Live ClastOS project data and canvas context"
} } }
```

Then `pi mcp list` should show `clastos: connected, 6 tools`. In a session,
`/mcp` shows connection state; run `/reload` after changing configuration.

## Tools

| Tool | Reads / does |
|---|---|
| `get_open_project` | Open project id, name, unit system |
| `get_canvas_context` | The renderer's passive snapshot: selected well/curve, viewport depth range, visible curves with track scales, crossplot/histogram state |
| `list_wells` | Well tree with curve counts and depth ranges |
| `search_objects` | Name search over wells, datasets, curves, tops, zone sets, vault files, workflows |
| `get_object_details` | One full record by type + id |
| `list_links` | A well's datasets/tops/zones, a dataset's curves, a curve's lineage |
| `propose_change` | Propose zone intervals for a well (purple overlay + decision card in the app; nothing changes until accepted) |
| `check_proposal` | Wait for the verdict (accepted/rejected, or still pending on timeout) |

Direct well/curve writes stay in the app panel behind approval cards.
Failures are plain-English `{"error": ...}` strings, never tracebacks.

## Proposals (L2 loop)

The terminal proposes, the user disposes in place on the canvas:

1. `propose_change(kind="zones", well_id, title, zones=[{name, top_md, base_md}], ...)` returns a `proposal_id` (status `pending`). Intervals render as purple bands on the well's zones track; a decision card offers Accept / Modify / Reject.
2. `check_proposal(proposal_id, timeout_s=50)` blocks until decided or the timeout lapses (`timed_out: true` — call again).
3. On accept the backend writes a real `zonation` dataset with the exact intervals (modified intervals included) and the card shows it on the canvas. On reject nothing changes.

Only `zones` proposals exist for now; `kind` anything else is a plain-English error.

## Grounding the conversation

The model cannot see the app on its own. Start turns that depend on visible
state with `get_canvas_context` (a pi skill instruction makes this automatic).
Without an open project view it reports "no live canvas context".

## Part 3 — OpenWebUI native MCP (no Docker)

OpenWebUI ≥0.6.31 speaks Streamable HTTP natively, which is exactly what
`/mcp` is. Its connection URL is static, so pin the backend port first:

```bash
CLASTOS_PORT=48127 npm start
```

The backend tries that port and falls back to a random one when occupied;
`~/.clastos/backend.port` always tells the truth — check it shows 48127
before continuing. (Without the env var, behavior is unchanged: random
port + port file.)

Then in OpenWebUI (admin): Settings → Integrations → External Tool Servers
→ `+` → switch Type from OpenAPI to **MCP (Streamable HTTP)** → URL
`http://127.0.0.1:48127/mcp`, no auth. The experimental warning is normal.
Attach the tools to a tool-capable model with Function Calling set to
Native (Workspace → Models → your model → Advanced Params, and check the
ClastOS tools — OpenWebUI only calls tools explicitly added to the model).

Decisions still happen on the canvas in the app; `check_proposal` reports
the verdict back to OpenWebUI. Docker-based OpenWebUI is not covered here —
it needs extra host allowlisting that is intentionally not enabled.

## Troubleshooting

- Bridge exits with "Open ClastOS first": app is closed or the port file is
  stale (the bridge checks `/health`, so a stale file fails clean instead of
  connecting to the wrong process).
- "No project is open": open a project in the app first; tools resolve the
  active project, with an explicit `project_id` override.
- After backend dependency changes: reinstall requirements (`mcp` package).

## For contributors

- Server: `backend/api/mcp_server.py` (mounted at `/mcp` in `backend/main.py`;
  fresh build per lifespan entry because the session manager runs once per
  instance). Tests: `backend/tests/test_mcp_server.py`.
- Proposals: `backend/api/proposals.py` + `backend/services/proposals.py` +
  `agent_proposals` table (`backend/database/tables/proposals/`).
  Tests: `backend/tests/test_proposals.py`.
- Canvas: `ProposalZonesOverlay.tsx` + `ProposalDecisionCard.tsx` + Zustand
  store under `src/renderer/features/agent/proposals/`.
- Bridge: `backend/mcp_bridge.py` (stdio↔HTTP relay, tools/list + tools/call
  only). Tests: `backend/tests/test_mcp_bridge.py`.
- Port file: `src/main/backendPortFile.ts`, wired in `backendManagerStart.ts`
  (write) and `backendManager.ts` stop (remove).
