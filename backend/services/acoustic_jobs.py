"""Async acoustic jobs: process-pool STC with a pollable handle.

A full-log STC run is minutes of CPU, so it cannot happen inside a
``/workflow/run`` request. Jobs run in a background thread that fans the depth
range out over a process pool; the caller gets a ``job_id`` immediately and
polls for progress.

Why ``spawn``: the desktop build is a PyInstaller bundle. ``fork`` is
unavailable there (and is deprecated on macOS), so every worker is started with
the spawn context and the frozen entry point must call
``multiprocessing.freeze_support()``. Worker functions are module-level and take
only picklable arguments (paths, dataclass params, integers).

Each worker opens the waveform cache with ``mmap_mode='r'`` and filters its own
±3-shot halo, so chunks never talk to each other and the result is bit-identical
to a single-process run.
"""
from __future__ import annotations

import multiprocessing as mp
import os
import sys
import threading
import time
import traceback
import uuid
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from petrophysics.acoustic import STCParams
from services.acoustic_store import AcousticCache, load_cache
from services.workflow_acoustic import (
    AcousticCancelled,
    compute_products,
    curve_dicts,
    summarise_run,
)

#: Below this many levels a pool costs more than it saves.
PARALLEL_THRESHOLD = 150
MAX_WORKERS = 8
MAX_STORED_RUNS = 4

_LOCK = threading.RLock()
_JOBS: dict[str, "Job"] = {}


@dataclass
class Job:
    job_id: str
    cache_dir: str
    params: STCParams
    mode: str
    depth_range: tuple[float | None, float | None] | None
    label: str = ""
    well_id: str | None = None
    write_curves: bool = False
    output_config: dict[str, Any] = field(default_factory=dict)
    status: str = "queued"
    progress: float = 0.0
    message: str = "Queued"
    created_at: float = field(default_factory=time.time)
    started_at: float | None = None
    finished_at: float | None = None
    error: str | None = None
    summary: dict[str, Any] | None = None
    curves: list[dict[str, Any]] = field(default_factory=list)
    run: dict[str, Any] | None = None
    cancel: threading.Event = field(default_factory=threading.Event)
    thread: threading.Thread | None = None

    def public(self) -> dict[str, Any]:
        payload = {
            "job_id": self.job_id,
            "status": self.status,
            "progress": round(float(self.progress), 4),
            "message": self.message,
            "label": self.label,
            "mode": self.mode,
            "created_at": self.created_at,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "elapsed_s": (
                round((self.finished_at or time.time()) - self.started_at, 2)
                if self.started_at
                else None
            ),
            "error": self.error,
            "summary": self.summary,
            "curves": self.curves,
            "has_run": self.run is not None,
        }
        return payload


# --------------------------------------------------------------------------
# Worker entry point (module level: must be importable under spawn)
# --------------------------------------------------------------------------


def _chunk_job(payload: tuple) -> tuple[int, int, dict[str, Any]]:
    cache_dir, params, mode, lo, hi = payload
    cache: AcousticCache = load_cache(cache_dir)
    products = compute_products(cache, params, mode, lo, hi)
    return lo, hi, {
        "r_profile": products["r_profile"],
        "r_tau": products["r_tau"],
        "t_profile": products["t_profile"],
        "t_tau": products["t_tau"],
        "t_valid": products["t_valid"],
        "engine": None,
    }


def _mp_context():
    """Spawn when it is required, fork when it is safe.

    The frozen desktop build (and Windows) cannot fork, so it must spawn — and
    the frozen entry point must call ``multiprocessing.freeze_support()``.
    Under the dev server and the test runner, fork is used: it starts in
    milliseconds and avoids re-importing the host's ``__main__``, which a spawn
    child would otherwise try to execute.
    """
    if getattr(sys, "frozen", False) or sys.platform == "win32":
        return mp.get_context("spawn")
    return mp.get_context("fork")


def worker_count(n_levels: int) -> int:
    if n_levels < PARALLEL_THRESHOLD:
        return 1
    cpus = os.cpu_count() or 2
    return max(1, min(MAX_WORKERS, cpus, max(1, n_levels // 200)))


def _chunk_edges(lo: int, hi: int, count: int) -> list[tuple[int, int]]:
    edges = [int(round(lo + (hi - lo) * k / count)) for k in range(count + 1)]
    return [(a, b) for a, b in zip(edges, edges[1:]) if b > a]


# --------------------------------------------------------------------------
# Submission
# --------------------------------------------------------------------------


def submit(
    cache_dir: str,
    params: STCParams,
    mode: str = "RT",
    depth_range: tuple[float | None, float | None] | None = None,
    *,
    label: str = "",
    well_id: str | None = None,
    write_curves: bool = False,
    output_config: dict[str, Any] | None = None,
) -> str:
    """Queue a run and return its id immediately."""
    job_id = f"acj_{uuid.uuid4().hex[:12]}"
    job = Job(
        job_id=job_id,
        cache_dir=cache_dir,
        params=params,
        mode=str(mode or "RT").upper(),
        depth_range=depth_range,
        label=label,
        well_id=well_id,
        write_curves=bool(write_curves and well_id),
        output_config=dict(output_config or {}),
    )
    job.thread = threading.Thread(target=_run_job, args=(job,), name=f"acoustic-{job_id}", daemon=True)
    with _LOCK:
        _JOBS[job_id] = job
        _evict_old_runs()
    job.thread.start()
    return job_id


def _run_job(job: Job) -> None:
    try:
        _set(job, status="running", started_at=time.time(), message="Loading waveform cache")
        cache = load_cache(job.cache_dir)

        if job.depth_range is None:
            lo, hi = 0, cache.n_levels
        else:
            lo, hi = cache.depth_indices(job.depth_range[0], job.depth_range[1])
        if hi <= lo:
            raise ValueError("The requested depth window contains no log levels.")

        n = hi - lo
        workers = worker_count(n)
        _set(job, message=f"Computing {n} depths on {workers} worker(s)")

        products = _compute(
            job, cache, lo, hi, workers, chunk_units=workers if workers > 1 else 1
        )
        if job.cancel.is_set():
            raise AcousticCancelled("The acoustic run was cancelled.")

        _set(job, progress=0.97, message="Picking")
        run = _assemble(job, cache, products, lo, hi)

        job.run = run
        job.summary = run["summary"]

        if job.write_curves:
            _set(job, progress=0.99, message="Writing curves")
            job.curves = _persist(job, run)

        _set(
            job,
            status="done",
            progress=1.0,
            finished_at=time.time(),
            message=_done_message(run, job.curves),
        )
    except AcousticCancelled as exc:
        _set(job, status="cancelled", finished_at=time.time(), message=str(exc))
    except Exception as exc:  # noqa: BLE001 - the handle must carry the failure
        traceback.print_exc()
        _set(
            job,
            status="error",
            finished_at=time.time(),
            error=str(exc) or exc.__class__.__name__,
            message="The acoustic run failed.",
        )
    finally:
        with _LOCK:
            _evict_old_runs()


def _compute(
    job: Job,
    cache: AcousticCache,
    lo: int,
    hi: int,
    workers: int,
    *,
    chunk_units: int,
) -> dict[str, Any]:
    """Run the depth loop, in-process for small ranges and in a pool otherwise."""
    n = hi - lo
    if workers <= 1:
        products = compute_products(
            cache,
            job.params,
            job.mode,
            lo,
            hi,
            progress=lambda f, message: _set(job, progress=0.02 + 0.93 * f, message=message),
            cancel=job.cancel,
        )
        return {
            "r_profile": products["r_profile"],
            "r_tau": products["r_tau"],
            "t_profile": products["t_profile"],
            "t_tau": products["t_tau"],
            "t_valid": products["t_valid"],
        }

    edges = _chunk_edges(lo, hi, max(1, chunk_units))
    payload = [(job.cache_dir, job.params, job.mode, a, b) for a, b in edges]
    assembled: dict[str, Any] = {
        "r_profile": None,
        "r_tau": None,
        "t_profile": None,
        "t_tau": None,
        "t_valid": None,
    }

    # First chunk gives the array shapes, so run it before allocating.
    context = _mp_context()
    completed = 0
    with context.Pool(processes=min(workers, len(payload))) as pool:
        async_result = pool.imap_unordered(_chunk_job, payload)
        while True:
            try:
                chunk_lo, chunk_hi, chunk = next(async_result)
            except StopIteration:
                break
            if job.cancel.is_set():
                pool.terminate()
                raise AcousticCancelled("The acoustic run was cancelled.")
            _place(assembled, chunk, chunk_lo - lo, chunk_hi - chunk_lo, n)
            completed += chunk_hi - chunk_lo
            _set(
                job,
                progress=0.02 + 0.93 * completed / n,
                message=f"Computed {completed}/{n} depths",
            )

    for key, value in assembled.items():
        if value is None:
            assembled[key] = np.zeros((0, 0), dtype=np.float32)
    return assembled


def _place(
    assembled: dict[str, Any],
    chunk: dict[str, Any],
    offset: int,
    length: int,
    total: int,
) -> None:
    for key in ("r_profile", "r_tau", "t_profile", "t_tau", "t_valid"):
        values = chunk.get(key)
        if values is None:
            continue
        if assembled[key] is None:
            dtype = values.dtype
            if values.ndim == 1:
                assembled[key] = np.zeros(total, dtype=dtype)
            else:
                assembled[key] = np.zeros((total, values.shape[1]), dtype=dtype)
            if key == "t_profile":
                assembled[key][:] = np.nan
        assembled[key][offset:offset + length] = values


def _assemble(
    job: Job,
    cache: AcousticCache,
    products: dict[str, Any],
    lo: int,
    hi: int,
) -> dict[str, Any]:
    """Reuse ``run_stc``'s shaping without recomputing the maps."""
    from petrophysics.acoustic import STCEngine, track

    engine = STCEngine(cache.geometry(), job.params)
    depth = np.asarray(cache.depth_m[lo:hi], dtype=float)
    run: dict[str, Any] = {
        "mode": job.mode,
        "slowness": engine.slowness,
        "times": engine.times,
        "inband": engine.inband,
        "depth_m": depth,
        "depth_index": (lo, hi),
        "n_levels": cache.n_levels,
        "params": job.params,
        "geometry": engine.geometry,
        "R": None,
        "T": None,
        "elapsed_s": round((time.time() - (job.started_at or time.time())), 2),
    }
    r_profile = products.get("r_profile")
    if r_profile is not None and r_profile.size:
        logs, stats_p, stats_s = track(r_profile, products["r_tau"], engine)
        run["R"] = {
            "profile": r_profile,
            "tau": products["r_tau"],
            "picks": logs,
            "gap_stats": {"P": stats_p, "S": stats_s},
        }
    t_profile = products.get("t_profile")
    if t_profile is not None and t_profile.size:
        logs, stats_p, stats_s = track(t_profile, products["t_tau"], engine)
        run["T"] = {
            "profile": t_profile,
            "tau": products["t_tau"],
            "valid": products["t_valid"],
            "picks": logs,
            "gap_stats": {"P": stats_p, "S": stats_s},
        }
    run["summary"] = summarise_run(run, cache)
    # Only the profile and the picks are consumed after tracking; dropping the
    # argmax cube halves the memory each retained job holds.
    for tag in ("R", "T"):
        if run.get(tag) is not None:
            run[tag]["tau"] = None
    return run


def _persist(job: Job, run: dict[str, Any]) -> list[dict[str, Any]]:
    from database.connection import get_db
    from services.workflow_acoustic import persist_curves

    with get_db.locked_connection() as conn:
        return persist_curves(conn, run, str(job.well_id), job.output_config)


def _done_message(run: dict[str, Any], curves: list[dict[str, Any]]) -> str:
    modes = run["summary"].get("modes", {})
    parts = []
    for tag, entry in modes.items():
        parts.append(f"{tag} P {entry['p_accepted']}/{run['summary']['n_levels']}")
    suffix = f"; wrote {len(curves)} curves" if curves else ""
    return "Done — " + ", ".join(parts) + suffix


# --------------------------------------------------------------------------
# Status / control
# --------------------------------------------------------------------------


def _set(job: Job, **updates: Any) -> None:
    with _LOCK:
        for key, value in updates.items():
            setattr(job, key, value)


def get(job_id: str) -> Job:
    with _LOCK:
        job = _JOBS.get(job_id)
    if job is None:
        raise KeyError(f"Acoustic job {job_id} was not found.")
    return job


def status(job_id: str) -> dict[str, Any]:
    return get(job_id).public()


def result_run(job_id: str) -> dict[str, Any]:
    job = get(job_id)
    if job.status != "done" or job.run is None:
        raise RuntimeError(f"Acoustic job {job_id} is {job.status}, not done.")
    return job.run


def cancel(job_id: str) -> dict[str, Any]:
    job = get(job_id)
    if job.status in ("done", "error", "cancelled"):
        return job.public()
    job.cancel.set()
    _set(job, message="Cancelling")
    return job.public()


def list_jobs() -> list[dict[str, Any]]:
    with _LOCK:
        jobs = sorted(_JOBS.values(), key=lambda item: item.created_at, reverse=True)
    return [job.public() for job in jobs]


def forget(job_id: str) -> None:
    with _LOCK:
        _JOBS.pop(job_id, None)


def _evict_old_runs() -> None:
    """Keep at most ``MAX_STORED_RUNS`` finished runs in memory."""
    with _LOCK:
        finished = [
            job for job in _JOBS.values()
            if job.status in ("done", "error", "cancelled") and job.run is not None
        ]
        finished.sort(key=lambda item: item.finished_at or 0.0)
        while len(finished) > MAX_STORED_RUNS:
            finished.pop(0).run = None


def reset_for_tests() -> None:
    with _LOCK:
        for job in _JOBS.values():
            job.cancel.set()
        _JOBS.clear()
