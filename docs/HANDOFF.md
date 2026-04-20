# ClastOS Handoff — Agent Multi-Turn Chat Replay Fixed

**Last agent:** Codex
**Date:** 2026-04-20

## Completed

- Fixed the agent panel multi-turn chat bug where existing threads replayed SSE history from `since=0`
- Added an event cursor in `AgentPanel` so follow-up turns subscribe only to unread events and do not close on a historical `done`
- Added `AgentPanel.test.tsx` regression coverage for second-turn sends on the same thread
- Re-ran backend pytest, frontend typecheck, frontend vitest, and frontend lint successfully

## Next

- Smoke-test the agent panel against a live provider profile to confirm multi-turn chat works end-to-end in the desktop app
- If chat still feels brittle, consider rehydrating existing threads from `/agent/threads/{thread_id}` instead of replaying SSE history on open
- Continue the earlier workflow migration smoke-test for saved workflows if that work resumes

## Warnings

- Multi-turn chat behavior is covered by a mocked frontend test, but the live provider path still needs a desktop smoke test
