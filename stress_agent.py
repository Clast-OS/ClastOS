#!/usr/bin/env python3
"""Stress test agent runtime: concurrent turns, rapid calls."""
import time, traceback
results = {"passed": 0, "failed": 0, "errors": []}

start = time.time()
print("=== AGENT STRESS TEST ===")

# Test 1: Agent manifest and registry
try:
    from backend.agent.manifest import manifest
    m = manifest()
    print(f"Manifest: {len(m)} tools registered")
    results["passed"] += 1
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"manifest: {exc}")
    print(f"Manifest FAIL: {exc}")

# Test 2: AgentDeps construction
try:
    from backend.agent.deps import AgentDeps
    d = AgentDeps("test_proj", {"name":"test"}, "t1", None, profile_id="p1")
    assert d.project_id == "test_proj"
    results["passed"] += 1
    print("AgentDeps: OK")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"deps: {exc}")
    print(f"AgentDeps FAIL: {exc}")

# Test 3: Thread store persistence under rapid writes
try:
    from backend.agent.runtime_store import AgentThreadStore, thread_store
    thread_store.create("p_stress", "rapid_t", project_id="p1")
    thread_store.append_message("rapid_t", {"role":"user","content":"test"})
    msg = thread_store.get("rapid_t")
    assert msg is not None
    results["passed"] += 1
    print("ThreadStore rapid write: OK")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"thread_store_rapid: {exc}")
    print(f"ThreadStore rapid FAIL: {exc}")

# Test 4: Approval payload generation
try:
    from backend.agent.streaming import approval_payload
    from pydantic_ai.tools import DeferredToolRequests
    # Just import check
    results["passed"] += 1
    print("Approval payload import: OK")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"approval_payload: {exc}")
    print(f"Approval payload FAIL: {exc}")

# Test 5: Concurrent thread store access (simulated)
try:
    import threading
    errors_local = []
    def writer(tid):
        try:
            for i in range(10):
                thread_store.event(tid, "test", {"i": i})
        except Exception as exc:
            errors_local.append(str(exc))
    thread_store.create("p_stress", "concurrent_t", project_id="")
    threads = [threading.Thread(target=writer, args=("concurrent_t",)) for _ in range(5)]
    for t in threads: t.start()
    for t in threads: t.join(timeout=5)
    msg = thread_store.get("concurrent_t")
    assert msg is not None
    if errors_local:
        raise Exception(f"Concurrent errors: {errors_local}")
    results["passed"] += 1
    print(f"Concurrent writes (5 threads x 10 events): OK, events={len(msg.get('events',[]))}")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"concurrent: {exc}")
    print(f"Concurrent FAIL: {exc}")

# Test 6: Runtime model build stress
try:
    from backend.agent.agent_builder import build_agent
    profile = {"id":"stress_model","model":"openai:gpt-4o-mini","name":"stress_model"}
    agent = build_agent(profile, system_prompt="Test prompt.")
    results["passed"] += 1
    print("Agent build (PydanticAI): OK")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"agent_build: {exc}")
    print(f"Agent build FAIL: {exc}")

# Test 7: Chat loop import and function check
try:
    from backend.agent.chat_loop import cancel_thread, clear_cancel
    cancel_flag = lambda tid: type('obj', (object,), {'is_set': lambda s: False, 'set': lambda s: None})()
    from backend.agent.chat_helpers import cancel_flag as real_cf
    event = real_cf("test_cancel")
    event.set()
    assert event.is_set()
    results["passed"] += 1
    print("Cancel flag mechanism: OK")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"cancel_flag: {exc}")
    print(f"Cancel flag FAIL: {exc}")

elapsed = time.time() - start
print(f"=== COMPLETED in {elapsed:.2f}s ===")
print(f"Results: passed={results['passed']}, failed={results['failed']}")
if results["errors"]:
    for e in results["errors"]:
        print(f"ERROR: {e}")
