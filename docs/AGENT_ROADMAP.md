# ClastOS Agent — SOTA Implementation Roadmap

## Vision

A state-of-the-art petrophysics copilot that is reliable, observable, and
proactive. The agent routes intent to the correct specialist, remembers
context across conversations, and autonomously executes multi-step
workflows with confidence scoring and self-correction.

---

## Phase 0 — Stability & Observability

**Goal:** See what the agent is doing. Know why it fails.

| Task | File(s) | Status |
|------|---------|--------|
| Structured logging on every tool call, LLM response, error | `agent/runtime.py`, `agent/chat_loop.py` | ✅ |
| HTTP retry with exponential backoff | `agent/http_json.py` | ✅ |
| Latency tracking per LLM call | `agent/runtime.py` | ✅ |
| Error classification (auth vs rate-limit vs model vs timeout) | `agent/error_text.py` | ✅ |

---

## Phase 1 — Reliable Command Execution

**Goal:** Every `/` command executes reliably. The agent never ignores a
slash command.

| Task | File(s) | Status |
|------|---------|--------|
| Wire slash dispatch into chat endpoint before LLM call | `api/agent.py` | ✅ |
| Tool-chain guard (track SOP lifecycle, auto-continue) | `agent/slash_dispatch.py` | ✅ |
| Dynamic system prompt injection (project context, available wells) | `agent/system_prompt.py` | ✅ |

---

## Phase 2 — Conversation Memory

**Goal:** Agent remembers context across turns without blowing up context
windows.

| Task | File(s) | Status |
|------|---------|--------|
| Sliding-window memory (keep last N, summarize older) | `agent/runtime_store.py` | |
| Structured context injection (current well, active canvas) | `agent/system_prompt.py` | |
| Cross-thread memory (recall from other threads) | `agent/runtime_store.py` | |
| Vector memory (semantic retrieval of past results) | `agent/` | |

---

## Phase 3 — Multi-Agent Architecture

**Goal:** Small fast router classifies intent; specialist agents handle
domains with focused tool subsets.

| Task | File(s) | Status |
|------|---------|--------|
| Build router agent (classify: SOP, petrophysics, data, canvas, admin, chat) | `agent/router.py` | |
| Extract specialist tool subsets per domain | `agent/tools/` | |
| Wire routing into `runtime.py` | `agent/runtime.py` | |
| Parallel specialist execution for independent tasks | `agent/` | |

---

## Phase 4 — Proactive & Autonomous Modes

**Goal:** Agent suggests next steps and autonomously runs multi-step
workflows.

| Task | File(s) | Status |
|------|---------|--------|
| Proactive suggestion engine after tool completion | `agent/runtime.py` | |
| Autonomous multi-step workflow runner | `agent/` | |
| Checkpoint/report after each workflow stage | `agent/` | |

---

## Phase 5 — Intelligence & Reliability

**Goal:** Confidence scoring, fallback chains, output validation,
self-correction.

| Task | File(s) | Status |
|------|---------|--------|
| Confidence scoring on tool results | `agent/tools/_common.py` | |
| Fallback chains (primary → smaller → cached → help) | `agent/runtime.py` | |
| Semantic caching of LLM responses | `agent/` | |
| Output validation (physical bounds, anomaly detection) | `agent/tools/` | |
| Self-correction loop on unexpected results | `agent/runtime.py` | |

---

## Phase 6 — Frontend Polish

**Goal:** Beautiful, responsive chat interface.

| Task | File(s) | Status |
|------|---------|--------|
| Markdown rendering of LLM responses | `src/renderer/features/agent/components/AgentMessages.tsx` | |
| Token-by-token streaming | `src/renderer/features/agent/api.ts` | |
| Tool call animation (expanding cards) | `src/renderer/features/agent/components/AgentMessages.tsx` | |
| Inline approval in message thread | `src/renderer/features/agent/components/` | |
| Agent state indicator (thinking, computing, error) | `src/renderer/features/agent/components/AgentHeader.tsx` | |

---

## Implementation Order

```
Phase 0 ──► Phase 1 ──► Phase 2 ──► Phase 3 ──► Phase 4 ──► Phase 5 ──► Phase 6
  (observe)  (reliable)  (remember)  (specialize) (proactive) (intelligent) (polish)
```

After each phase, review with a separate agent to validate correctness.
