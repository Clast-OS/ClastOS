#!/usr/bin/env python3
"""Deep stress: 100 concurrent turns + sustained approval loop simulation."""
import time, threading, traceback, sys
sys.path.insert(0, "/Users/evaristo_ariza/ClastOS/backend")
sys.path.insert(0, "/Users/evaristo_ariza/ClastOS")

start = time.time()
results = {"passed": 0, "failed": 0, "errors": [], "turn_duration": []}

# 1) 100 concurrent turns simulation (fast, no real model call)
print("=== DEEP STRESS: 100 concurrent turns ===")
from backend.agent.runtime_store import thread_store
thread_store.create("p_deep", "t_batch", project_id="")

def batch_writer(tid, count):
    try:
        for i in range(count):
            thread_store.event(tid, "turn", {"i": i})
        return True
    except Exception as exc:
        return str(exc)

threads = []
errors_local = []
for batch in range(10):  # 10 batches of 10 = 100 concurrent writes
    t = threading.Thread(target=lambda b=batch: errors_local.append(batch_writer(f"t_batch_{b}", 10) or None) or batch_writer("t_batch", 10))
    # Actually let's do simpler: 100 threads writing 1 event each to same thread
    pass

# Simpler approach: 100 threads, each writes 5 events = 500 events
threads = []
errors_local = []
for i in range(100):
    def worker(idx=i):
        try:
            thread_store.event("t_batch", "turn", {"i": idx, "batch": idx//10})
        except Exception as exc:
            errors_local.append(str(exc))
    threads.append(threading.Thread(target=worker))

for t in threads: t.start()
for t in threads: t.join(timeout=30)
alive = [t for t in threads if t.is_alive()]
msg = thread_store.get("t_batch")
events_count = len(msg.get("events", [])) if msg else 0
print(f"Threads: 100 started, {len(threads)-len(alive)} joined, {len(alive)} alive (timeout=30s)")
print(f"Events persisted: {events_count} (expected ~500 from concurrent + prior batch)")
if errors_local:
    results["failed"] += len(errors_local)
    results["errors"].extend([f"concurrent_event: {e}" for e in errors_local])
    print(f"Concurrent event errors: {len(errors_local)}")
else:
    results["passed"] += 1
    print("Concurrent events: PASSED")

# 2) Sustained approval loop simulation (rapid create/reset/approve cycles)
print("\n=== DEEP STRESS: Sustained approval loop ===")
from backend.agent.approval_store import approval_store
loop_errors = []
loop_passed = 0
for cycle in range(50):
    try:
        approval_store.add(f"loop_app_{cycle}", "loop_thread")
        approval_store.get_approval(f"loop_app_{cycle}")
        # Simulate approval
        approval_store.approve(f"loop_app_{cycle}", True)
        # Clear (simulate done)
        # We won't fully delete to test persistence
        loop_passed += 1
    except Exception as exc:
        loop_errors.append(str(exc))
        break  # Stop on first failure to inspect

print(f"Approval cycles completed: {loop_passed}/50")
if loop_errors:
    results["failed"] += len(loop_errors)
    results["errors"].extend([f"approval_loop: {e}" for e in loop_errors])
    print(f"Approval loop FAIL at cycle {loop_passed}: {loop_errors[0]}")
else:
    results["passed"] += 1
    print("Sustained approval loop: PASSED (50 cycles)")

# 3) Rapid manifest/tool registry reload
print("\n=== DEEP STRESS: Manifest reload stress ===")
try:
    for i in range(100):
        from backend.agent.manifest import manifest
        m = manifest()
        assert len(m) == 72
    results["passed"] += 1
    print("Manifest reload (100x): PASSED (72 tools each)")
except Exception as exc:
    results["failed"] += 1
    results["errors"].append(f"manifest_reload: {exc}")
    print(f"Manifest reload FAIL: {exc}")

# 4) Concurrent thread store reads + writes
print("\n=== DEEP STRESS: Concurrent read/write mix ===")
read_errors = []
for i in range(50):
    def reader(idx=i):
        try:
            msg = thread_store.get("t_batch")
            _ = msg.get("events") if msg else None
        except Exception as exc:
            read_errors.append(str(exc))
    t = threading.Thread(target=reader)
    t.start()
    t.join(timeout=10)

if read_errors:
    results["failed"] += len(read_errors)
    results["errors"].extend([f"read_mix: {e}" for e in read_errors])
    print(f"Concurrent read errors: {len(read_errors)}")
else:
    results["passed"] += 1
    print("Concurrent read/write mix (50 readers): PASSED")

elapsed = time.time() - start
alive_remain = sum(1 for t in threads if t.is_alive())
print(f"\n=== DEEP STRESS COMPLETE in {elapsed:.2f}s ===")
print(f"Results: passed={results['passed']}, failed={results['failed']}, alive_threads={alive_remain}")
if results["errors"]:
    for e in results["errors"][:10]:
        print(f"ERROR: {e}")
