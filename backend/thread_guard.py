"""Single-thread guard for OpenMP-adjacent native runtimes.

XGBoost/CatBoost/LightGBM each bundle their own libomp and torch brings
another: fitting a booster then a torch model in one process deadlocks
inside the autograd engine. The hang reproduces at OMP_NUM_THREADS=4;
only 1 is safe. This costs nothing at log-data sizes (HGB 1.5-1.9s
-> 0.3s, ExtraTrees via processes unchanged). Do not "optimize" away.

Import this module before any numerical import (numpy/sklearn/torch/
xgboost/...) so the env vars land before the first parallel region.
`apply_runtime_limits()` caps already-imported pools (torch,
threadpoolctl) and is safe to call repeatedly.
"""

from __future__ import annotations

import os

THREAD_VARS = (
    "OMP_NUM_THREADS",
    "OPENBLAS_NUM_THREADS",
    "MKL_NUM_THREADS",
    "VECLIB_MAXIMUM_THREADS",
    "NUMEXPR_NUM_THREADS",
)

THREAD_LIMIT = "1"

# Opt-out for local perf experiments only. Default forces "1" even when
# the ambient environment sets a higher value, because setdefault would
# silently keep the deadlocking configuration.
ALLOW_OVERRIDE_ENV = "CLASTOS_ALLOW_THREAD_OVERRIDE"


def apply_thread_guard() -> dict[str, str]:
    """Pin every thread-pool var to "1". Returns the applied mapping."""
    allow_override = os.getenv(ALLOW_OVERRIDE_ENV) == "1"
    applied: dict[str, str] = {}
    for name in THREAD_VARS:
        if allow_override:
            applied[name] = os.environ.setdefault(name, THREAD_LIMIT)
        else:
            applied[name] = os.environ.get(name, THREAD_LIMIT)
            os.environ[name] = THREAD_LIMIT
            applied[name] = THREAD_LIMIT
    return applied


def apply_runtime_limits() -> None:
    """Cap live native pools (torch, threadpoolctl). Best-effort, no raise."""
    try:
        import torch

        torch.set_num_threads(1)
        try:
            torch.set_num_interop_threads(1)
        except RuntimeError:
            pass
    except ImportError:
        pass
    try:
        import threadpoolctl

        threadpoolctl.threadpool_limits(limits=1)
    except ImportError:
        pass


apply_thread_guard()
