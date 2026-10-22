"""Acoustic workflow service: vault DLIS → waveform cache → STC → curves.

The compute itself lives in :mod:`petrophysics.acoustic` and is pure. This
module owns everything impure: resolving a vault file, building the project
cache, running the depth loop with bounded memory, and shaping the results into
the ``save_curve_output`` contract.

Memory stays flat by design. The original pipeline materialises a
``n_depth × 236 × 44`` coherence cube per mode (~494 MB at 5948 levels); here
each depth's map is reduced to ``(profile, tau)`` and discarded, so the run
holds two ``n_depth × 236`` arrays per mode (~5.6 MB each).
"""
from __future__ import annotations

import os
import threading
import time
from typing import Any, Callable

import numpy as np

from petrophysics.acoustic import (
    AcousticGeometry,
    STCEngine,
    STCParams,
    receiver_map,
    reduce_map,
    track,
    transmitter_stack,
)
from petrophysics.acoustic.picks import GAP_KEYS
from services.acoustic_store import (
    DEFAULT_DT_US,
    DEFAULT_FRAME,
    DEFAULT_REF_RECEIVER,
    DEFAULT_WAVEFORM_CHANNEL,
    AcousticCache,
    AcousticStoreError,
    acoustic_capability,
    cache_dir,
    ensure_cache,
    inspect_dlis,
    load_cache,
)

Progress = Callable[[float, str], None]

#: Curve emitted per mode. ``measurement`` is the ClastOS canonical code; the
#: QC curves deliberately carry none so they cannot be mistaken for a logged
#: physical measurement by downstream property resolution.
CURVE_SPECS = (
    ("STC_P_{mode}", "us/ft", "sonic_dt", "Compressional slowness from STC"),
    ("STC_P_COH_{mode}", "", None, "Coherence at the compressional pick"),
    ("STC_P_TAU_{mode}", "us", None, "Compressional intercept time"),
    ("STC_S_{mode}", "us/ft", "sonic_dts", "Shear slowness from STC"),
    ("STC_S_COH_{mode}", "", None, "Coherence at the shear pick"),
    ("STC_S_TAU_{mode}", "us", None, "Shear intercept time"),
)

MODE_LABEL = {"R": "receiver", "T": "transmitter"}


class AcousticCancelled(RuntimeError):
    """Raised when a running job is cancelled by the caller."""


# --------------------------------------------------------------------------
# Vault resolution
# --------------------------------------------------------------------------


def resolve_vault_source(conn, vault_file_id: str, project_path: str) -> dict[str, Any]:
    """Locate a vault DLIS on disk and return the identity needed downstream."""
    row = conn.execute(
        "SELECT file_id, well_id, file_name, file_path, file_type "
        "FROM vault_files WHERE file_id = ?",
        [vault_file_id],
    ).fetchone()
    if not row:
        raise AcousticStoreError(f"Vault file {vault_file_id} was not found.")
    file_id, well_id, file_name, relative_path, file_type = row
    full_path = os.path.join(project_path, relative_path)
    if not os.path.isfile(full_path):
        raise AcousticStoreError(f"Vault file missing at: {full_path}")
    if str(file_type or "").lower() not in ("dlis", "lis"):
        raise AcousticStoreError(
            f"{file_name} is a {file_type or 'unknown'} file. The sonic loader "
            f"needs a DLIS file."
        )
    return {
        "file_id": str(file_id),
        "well_id": str(well_id) if well_id else None,
        "file_name": str(file_name or os.path.basename(full_path)),
        "path": full_path,
        "file_type": str(file_type or "dlis").lower(),
    }


# --------------------------------------------------------------------------
# Scope / source selection (Acoustic Formatter)
# --------------------------------------------------------------------------


def scope_wells(scope: dict[str, Any] | None) -> list[dict[str, str]]:
    """Distinct wells named by a Scope contract, or a legacy single-well row."""
    if not isinstance(scope, dict):
        return []
    rows = scope.get("resolved")
    if isinstance(rows, list) and rows:
        wells: dict[str, dict[str, str]] = {}
        for row in rows:
            if not isinstance(row, dict):
                continue
            well_id = str(row.get("well_id") or "").strip()
            if not well_id or well_id in wells:
                continue
            wells[well_id] = {
                "well_id": well_id,
                "well_name": str(row.get("well_name") or "Well"),
            }
        return list(wells.values())
    well_id = str(scope.get("well_id") or "").strip()
    if not well_id:
        return []
    return [{"well_id": well_id, "well_name": str(scope.get("well_name") or "Well")}]


def scope_dataset_ids(scope: dict[str, Any] | None) -> set[str]:
    """Datasets the user actually selected in the upstream Scope."""
    if not isinstance(scope, dict):
        return set()
    rows = scope.get("resolved")
    if not isinstance(rows, list):
        return set()
    return {
        str(row["dataset_id"])
        for row in rows
        if isinstance(row, dict) and row.get("dataset_id")
    }


def resolve_acoustic_sources(
    conn, project_path: str, well_id: str, dataset_ids: set[str] | None = None
) -> list[dict[str, Any]]:
    """DLIS files that can hold this well's waveforms, best candidate first.

    A file qualifies when it is linked to the well directly (older vaults) or
    through a dataset written from it. Datasets selected in the scope rank
    first, then other loaded datasets, then unlinked vault files, so the
    formatter reads what the user loaded instead of guessing among vault files.
    """
    rows = conn.execute(
        "SELECT vf.file_id, vf.file_name, vf.file_path, vf.well_id,"
        " d.dataset_id, d.dataset_name"
        " FROM vault_files vf"
        " LEFT JOIN datasets d ON d.source_file_id = vf.file_id AND d.well_id = ?"
        " WHERE lower(coalesce(vf.file_type, '')) = 'dlis'"
        "   AND (vf.well_id = ? OR d.dataset_id IS NOT NULL)"
        " ORDER BY vf.date_loaded DESC",
        [well_id, well_id],
    ).fetchall()
    selected = dataset_ids or set()
    chosen: dict[str, dict[str, Any]] = {}
    for file_id, file_name, file_path, vault_well, dataset_id, dataset_name in rows:
        key = str(file_id)
        candidate = {
            "file_id": key,
            "file_name": str(file_name or os.path.basename(str(file_path))),
            "file_path": str(file_path),
            "full_path": os.path.join(project_path, str(file_path)),
            "vault_well_id": str(vault_well) if vault_well else None,
            "dataset_id": str(dataset_id) if dataset_id else None,
            "dataset_name": str(dataset_name) if dataset_name else None,
        }
        candidate["rank"] = _source_rank(candidate, selected)
        current = chosen.get(key)
        if current is None or candidate["rank"] < current["rank"]:
            chosen[key] = candidate
    return sorted(chosen.values(), key=lambda item: item["rank"])


def _source_rank(source: dict[str, Any], selected: set[str]) -> int:
    if source["dataset_id"] and source["dataset_id"] in selected:
        return 0
    if source["dataset_id"]:
        return 1
    return 2


def select_acoustic_source(
    conn,
    project_path: str,
    well: dict[str, str],
    config: dict[str, Any],
    dataset_ids: set[str] | None = None,
) -> dict[str, Any]:
    """Inspect candidate DLIS files until one can feed the STC kernel."""
    candidates = resolve_acoustic_sources(conn, project_path, well["well_id"], dataset_ids)
    if not candidates:
        raise AcousticStoreError(
            f"No DLIS is loaded for well '{well['well_name']}'. Load the sonic "
            f"DLIS first, then run the Acoustic Formatter."
        )
    requested = _text(config.get("channel")) or None
    frame = _text(config.get("frame")) or None
    considered: list[dict[str, Any]] = []
    for candidate in candidates:
        try:
            inspection = inspect_dlis(candidate["full_path"], frame_name=frame)
        except AcousticStoreError as exc:
            considered.append({**candidate, "supported": False, "reason": str(exc)})
            continue
        capability = acoustic_capability(inspection, channel=requested)
        considered.append({
            **candidate,
            "tool": _tool_label(capability["tool"]),
            "frame": capability["frame"],
            "channel": capability["channel"],
            "supported": capability["supported"],
            "reason": capability["reason"],
        })
        if capability["supported"]:
            return {
                **candidate,
                "inspection": inspection,
                "capability": capability,
                "considered": considered,
            }
    raise AcousticStoreError(_no_source_message(well, considered))


def _no_source_message(
    well: dict[str, str], considered: list[dict[str, Any]]
) -> str:
    lines = [
        f"None of the DLIS files loaded for well '{well['well_name']}' can feed "
        f"the acoustic STC kernel:"
    ]
    for item in considered:
        dataset = f" [{item['dataset_name']}]" if item.get("dataset_name") else ""
        lines.append(f"- {item['file_name']}{dataset}: {item.get('reason') or 'unusable'}")
    lines.append(
        "Load a SonicScanner monopole DLIS (WFA3_MONO, 13 receivers x 512 samples) "
        "for this well first."
    )
    return "\n".join(lines)


def _tool_label(tool: dict[str, Any] | None) -> str:
    if not tool:
        return "unknown tool"
    for key in ("description", "trademark_name", "name"):
        value = str(tool.get(key) or "").strip()
        if value:
            return value
    return "unknown tool"


def _text(value: Any) -> str:
    return str(value or "").strip()


def open_waveform_cache(
    conn,
    vault_file_id: str,
    project_path: str,
    *,
    frame: str = DEFAULT_FRAME,
    waveform_channel: str = DEFAULT_WAVEFORM_CHANNEL,
    depth_channel: str | None = None,
    dt_us: float = DEFAULT_DT_US,
    ref_receiver: int = DEFAULT_REF_RECEIVER,
    force: bool = False,
    progress: Progress | None = None,
) -> tuple[AcousticCache, dict[str, Any]]:
    """Resolve the vault file, build or reuse its cache, and open it."""
    source = resolve_vault_source(conn, vault_file_id, project_path)
    directory = cache_dir(project_path, source["file_id"])
    manifest = ensure_cache(
        source["path"],
        directory,
        frame=frame,
        waveform_channel=waveform_channel,
        depth_channel=depth_channel,
        dt_us=dt_us,
        ref_receiver=ref_receiver,
        force=force,
        progress=progress,
    )
    cache = load_cache(directory)
    return cache, {**source, "cache_dir": directory, "manifest": manifest}


# --------------------------------------------------------------------------
# Parameters
# --------------------------------------------------------------------------

PARAM_FIELDS = (
    "filt_len", "f_lo", "f_hi", "nrsa", "win_us",
    "s_min", "s_max", "s_step", "t_min", "t_max", "t_step",
    "sb_w", "sb_off", "s_w", "coh_thr", "p_lo", "p_hi", "s_lo", "s_hi",
    "mud_dt", "t0_min", "t0_max", "rt_tol", "vr_lo", "vr_hi", "nshots",
)

# The workflow node config and the lab both spell these in camelCase; the
# service and the standalone pipeline use snake_case. Translate at the edge so
# one whitelist continues to guard both entry points.
PARAM_ALIASES = {
    "cohThr": "coh_thr",
    "pLo": "p_lo",
    "pHi": "p_hi",
    "sLo": "s_lo",
    "sHi": "s_hi",
    "winUs": "win_us",
    "filtLen": "filt_len",
    "nrsa": "nrsa",
    "nshots": "nshots",
    "sMin": "s_min",
    "sMax": "s_max",
    "sStep": "s_step",
    "tMin": "t_min",
    "tMax": "t_max",
    "tStep": "t_step",
    "t0Min": "t0_min",
    "t0Max": "t0_max",
    "mudDt": "mud_dt",
    "rtTol": "rt_tol",
    "vpvsMin": "vr_lo",
    "vpvsMax": "vr_hi",
}


def params_from_config(config: dict[str, Any] | None) -> STCParams:
    """Build STCParams from a workflow/lab config, ignoring unknown keys.

    Only the whitelisted fields are read: a config arriving over HTTP must not
    be able to set arbitrary attributes on the parameter object.
    """
    payload = dict(config or {})
    for alias, field in PARAM_ALIASES.items():
        if alias in payload and field not in payload:
            payload[field] = payload[alias]
    values = {}
    for name in PARAM_FIELDS:
        if name not in payload or payload[name] is None:
            continue
        raw = payload[name]
        try:
            values[name] = int(raw) if name in ("filt_len", "nrsa", "nshots") else float(raw)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"STC parameter '{name}' must be a number.") from exc
    return STCParams(**values)


# --------------------------------------------------------------------------
# Run
# --------------------------------------------------------------------------


def _frame_reader(cache: AcousticCache, engine: STCEngine):
    frames: dict[int, np.ndarray] = {}
    anchors: dict[int, float] = {}

    def frame(index: int) -> np.ndarray:
        if index not in frames:
            frames[index] = engine.filter_gather(np.asarray(cache.waveforms[index]))
            anchors[index] = engine.anchor(frames[index])
        return frames[index]

    return frames, anchors, frame


def compute_products(
    cache: AcousticCache,
    params: STCParams,
    mode: str,
    lo: int,
    hi: int,
    *,
    progress: Progress | None = None,
    cancel: threading.Event | None = None,
    progress_every: int = 25,
) -> dict[str, Any]:
    """Depth loop for one global index range. No tracking, no summary.

    Split out from :func:`run_stc` so a worker process can compute a chunk and
    return only the reduced products. The chunk needs a ±nshots/2 frame halo,
    which it filters itself — filtering is a pure function of the raw gather, so
    this is bit-identical to computing the whole log in one pass.
    """
    mode = str(mode or "RT").upper()
    if mode not in ("R", "T", "RT"):
        raise ValueError(f"Unknown STC mode '{mode}'. Use R, T, or RT.")

    engine = STCEngine(cache.geometry(), params)
    n_full = cache.n_levels
    lo = max(0, int(lo))
    hi = min(int(hi), n_full)
    n = hi - lo
    if n <= 0:
        raise ValueError("The requested depth window contains no log levels.")

    want_r = mode in ("R", "RT")
    want_t = mode in ("T", "RT")
    ns = engine.n_slowness

    r_profile = np.zeros((n, ns), dtype=np.float32) if want_r else None
    r_tau = np.zeros((n, ns), dtype=np.int16) if want_r else None
    t_profile = np.full((n, ns), np.nan, dtype=np.float32) if want_t else None
    t_tau = np.zeros((n, ns), dtype=np.int16) if want_t else None
    t_valid = np.zeros(n, dtype=bool) if want_t else None

    frames, anchors, frame_of = _frame_reader(cache, engine)
    shot_maps: dict[int, np.ndarray] = {}
    shot_start, shot_rel = engine.centered_subarray()
    nrsa = int(params.nrsa)
    half = int(params.nshots) // 2
    keep_back = half + 3

    started = time.time()

    def check_cancel() -> None:
        if cancel is not None and cancel.is_set():
            raise AcousticCancelled("The acoustic run was cancelled.")

    def centered(index: int) -> np.ndarray:
        if index not in shot_maps:
            shot_maps[index] = engine.stc_map(frame_of(index), shot_start, nrsa, shot_rel)
        return shot_maps[index]

    for offset, di in enumerate(range(lo, hi)):
        check_cancel()

        if want_r:
            profile, tau = reduce_map(receiver_map(engine, frame_of(di)), engine.inband)
            r_profile[offset] = profile
            r_tau[offset] = tau

        if want_t:
            for j in range(di - half, di + half + 1):
                if 0 <= j < n_full:
                    centered(j)
            stacked = transmitter_stack(engine, shot_maps, anchors, di, n_full)
            if stacked is not None:
                profile, tau = reduce_map(stacked, engine.inband)
                t_profile[offset] = profile
                t_tau[offset] = tau
                t_valid[offset] = True

        for key in [key for key in frames if key < di - keep_back]:
            del frames[key]
            anchors.pop(key, None)
        for key in [key for key in shot_maps if key < di - keep_back]:
            del shot_maps[key]

        if progress is not None and (offset % max(1, progress_every) == 0 or offset == n - 1):
            fraction = (offset + 1) / n
            progress(fraction, f"Depth {float(cache.depth_m[di]):.1f} m ({offset + 1}/{n})")

    return {
        "engine": engine,
        "mode": mode,
        "lo": lo,
        "hi": hi,
        "n_full": n_full,
        "r_profile": r_profile,
        "r_tau": r_tau,
        "t_profile": t_profile,
        "t_tau": t_tau,
        "t_valid": t_valid,
        "elapsed_s": round(time.time() - started, 2),
    }


def run_stc(
    cache: AcousticCache,
    params: STCParams,
    mode: str = "RT",
    depth_range: tuple[float | None, float | None] | None = None,
    *,
    progress: Progress | None = None,
    cancel: threading.Event | None = None,
    progress_every: int = 25,
) -> dict[str, Any]:
    """Compute STC products and picks over a depth range of a loaded cache.

    ``mode`` is ``'R'`` (receiver), ``'T'`` (transmitter), or ``'RT'``. Memory
    stays flat: only the reduced ``(profile, tau)`` arrays survive the loop.
    """
    mode = str(mode or "RT").upper()
    if mode not in ("R", "T", "RT"):
        raise ValueError(f"Unknown STC mode '{mode}'. Use R, T, or RT.")

    n_full = cache.n_levels
    if depth_range is None:
        lo, hi = 0, n_full
    else:
        lo, hi = cache.depth_indices(depth_range[0], depth_range[1])
    if hi <= lo:
        raise ValueError(
            "The requested depth window contains no log levels. "
            "Widen the window or check the file's depth range."
        )

    products = compute_products(
        cache,
        params,
        mode,
        lo,
        hi,
        progress=progress,
        cancel=cancel,
        progress_every=progress_every,
    )
    engine: STCEngine = products["engine"]
    depth = np.asarray(cache.depth_m[lo:hi], dtype=float)

    if progress is not None:
        progress(1.0, "Picking")

    run: dict[str, Any] = {
        "mode": mode,
        "slowness": engine.slowness,
        "times": engine.times,
        "inband": engine.inband,
        "depth_m": depth,
        "depth_index": (lo, hi),
        "n_levels": n_full,
        "params": params,
        "geometry": engine.geometry,
        "R": None,
        "T": None,
        "elapsed_s": products["elapsed_s"],
    }

    if products["r_profile"] is not None:
        logs, stats_p, stats_s = track(products["r_profile"], products["r_tau"], engine)
        run["R"] = {
            "profile": products["r_profile"],
            "tau": products["r_tau"],
            "picks": logs,
            "gap_stats": {"P": stats_p, "S": stats_s},
        }
    if products["t_profile"] is not None:
        logs, stats_p, stats_s = track(products["t_profile"], products["t_tau"], engine)
        run["T"] = {
            "profile": products["t_profile"],
            "tau": products["t_tau"],
            "valid": products["t_valid"],
            "picks": logs,
            "gap_stats": {"P": stats_p, "S": stats_s},
        }

    run["summary"] = summarise_run(run, cache)
    return run


def summarise_run(run: dict[str, Any], cache: AcousticCache | None = None) -> dict[str, Any]:
    """Small, JSON-serialisable report of what the run accepted and rejected."""
    depth = run["depth_m"]
    summary: dict[str, Any] = {
        "mode": run["mode"],
        "n_levels": int(depth.size),
        "depth_min_m": float(depth[0]) if depth.size else None,
        "depth_max_m": float(depth[-1]) if depth.size else None,
        "elapsed_s": run.get("elapsed_s"),
        "modes": {},
    }

    for tag in ("R", "T"):
        block = run.get(tag)
        if block is None:
            continue
        picks = block["picks"]
        p_values = picks["P"]
        s_values = picks["S"]
        entry: dict[str, Any] = {
            "p_accepted": int(np.isfinite(p_values).sum()),
            "s_accepted": int(np.isfinite(s_values).sum()),
            "p_coverage": round(float(np.isfinite(p_values).mean()), 4),
            "s_coverage": round(float(np.isfinite(s_values).mean()), 4),
            "p_median_us_ft": _nanmedian(p_values),
            "s_median_us_ft": _nanmedian(s_values),
            "gaps": {
                "P": {key: int(block["gap_stats"]["P"].get(key, 0)) for key in GAP_KEYS},
                "S": {key: int(block["gap_stats"]["S"].get(key, 0)) for key in GAP_KEYS},
            },
            "label": MODE_LABEL.get(tag, tag),
        }
        if tag == "T" and "valid" in block:
            entry["transmitter_estimate_coverage"] = round(
                float(np.mean(block["valid"])), 4
            )
        summary["modes"][tag] = entry

    r_block, t_block = run.get("R"), run.get("T")
    if r_block is not None and t_block is not None:
        difference = r_block["picks"]["P"] - t_block["picks"]["P"]
        finite = np.isfinite(difference)
        tolerance = float(run["params"].rt_tol)
        summary["rt_agreement"] = {
            "tolerance_us_ft": tolerance,
            "compared": int(finite.sum()),
            "within_tolerance": int(np.sum(finite & (np.abs(difference) <= tolerance))),
            "median_bias_us_ft": _nanmedian(difference),
        }

    if cache is not None:
        summary["vendor"] = _vendor_comparison(run, cache)
    return summary


def _nanmedian(values: np.ndarray) -> float | None:
    array = np.asarray(values, dtype=float)
    finite = array[np.isfinite(array)]
    return float(np.median(finite)) if finite.size else None


def _vendor_comparison(run: dict[str, Any], cache: AcousticCache) -> dict[str, Any]:
    """QC comparison against vendor slowness. Never feeds a pick."""
    lo, hi = run["depth_index"]
    out: dict[str, Any] = {}
    pairs = (("R", "dtco"), ("T", "dtco"), ("R", "dtsm"), ("T", "dtsm"))
    for mode, vendor_name in pairs:
        block = run.get(mode)
        vendor = cache.vendor.get(vendor_name)
        if block is None or vendor is None:
            continue
        reference = np.asarray(vendor[lo:hi], dtype=float)
        for curve, key in (("P", "P"), ("S", "S")):
            picks = block["picks"][key]
            finite = np.isfinite(picks) & np.isfinite(reference)
            # Four overlapping samples is the floor for a median to mean
            # anything; below that the run is a preview and QC is just noise.
            if finite.sum() < 4:
                continue
            delta = picks[finite] - reference[finite]
            out[f"{mode}_{curve}_vs_{vendor_name.upper()}"] = {
                "compared": int(finite.sum()),
                "median_bias_us_ft": float(np.median(delta)),
                "median_abs_us_ft": float(np.median(np.abs(delta))),
            }
    return out


# --------------------------------------------------------------------------
# Curve shaping
# --------------------------------------------------------------------------


def _series(values: np.ndarray) -> list[float | None]:
    array = np.asarray(values, dtype=float)
    return [float(value) if np.isfinite(value) else None for value in array]


def curve_dicts(
    run: dict[str, Any],
    well_id: str,
    *,
    prefix: str = "",
    include_qc: bool = True,
) -> list[dict[str, Any]]:
    """Shape a run into ``save_curve_output`` curve dicts.

    Depth is repeated on every curve because each curve is committed as an
    independent row set; the persistence helper does not share a depth index.
    """
    if not well_id:
        raise ValueError(
            "The waveform source has no well assigned. Attach it to a well "
            "before writing STC curves."
        )
    depth = [float(value) for value in np.asarray(run["depth_m"], dtype=float)]
    curves: list[dict[str, Any]] = []

    for tag in ("R", "T"):
        block = run.get(tag)
        if block is None:
            continue
        picks = block["picks"]
        series = {
            "P": picks["P"],
            "P_COH": picks["P_coh"],
            "P_TAU": picks["P_tau"],
            "S": picks["S"],
            "S_COH": picks["S_coh"],
            "S_TAU": picks["S_tau"],
        }
        for name, unit, measurement, note in CURVE_SPECS:
            key = name.split("_{mode}")[0].replace("STC_", "")
            curve_name = f"{prefix}{name.format(mode=tag)}"
            values = series.get(key)
            if values is None:
                continue
            if not include_qc and key not in ("P", "S"):
                continue
            curves.append({
                "well_id": str(well_id),
                "dataset_id": None,
                "source_curve_id": None,
                "curve_name": curve_name,
                "unit": unit,
                "measurement": measurement,
                "depth": depth,
                "value": _series(values),
                "summary": {"note": note, "mode": MODE_LABEL.get(tag, tag)},
            })

    r_block, t_block = run.get("R"), run.get("T")
    if r_block is not None and t_block is not None:
        difference = r_block["picks"]["P"] - t_block["picks"]["P"]
        tolerance = float(run["params"].rt_tol)
        flag = np.where(np.isfinite(difference), (np.abs(difference) > tolerance).astype(float), np.nan)
        curves.append({
            "well_id": str(well_id),
            "dataset_id": None,
            "source_curve_id": None,
            "curve_name": f"{prefix}STC_RT_DIFF",
            "unit": "us/ft",
            "measurement": None,
            "depth": depth,
            "value": _series(difference),
            "summary": {"note": "Receiver minus transmitter compressional slowness", "mode": "QC"},
        })
        curves.append({
            "well_id": str(well_id),
            "dataset_id": None,
            "source_curve_id": None,
            "curve_name": f"{prefix}STC_RT_FLAG",
            "unit": "",
            "measurement": None,
            "depth": depth,
            "value": _series(flag),
            "summary": {
                "note": f"1 where |R-T| exceeds {tolerance:g} us/ft",
                "mode": "QC",
            },
        })
    return curves


def persist_curves(
    conn,
    run: dict[str, Any],
    well_id: str,
    output_config: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Write every curve a run produces and return the saved descriptors.

    ``target=None`` is the get-or-create path: the first curve creates the
    dataset, the rest reuse it by name. ``target="new"`` would mint one dataset
    per curve, which is never what a multi-curve run wants.
    """
    from services.workflow_curve_output import save_curve_output

    config = {
        "target": None,
        "dataset_name": "Sonic STC",
        "on_conflict": "overwrite",
    }
    config.update(output_config or {})
    written: list[dict[str, Any]] = []
    for curve in curve_dicts(run, well_id):
        saved = save_curve_output(
            conn,
            curve,
            {"writeEnabled": True, "curveName": curve["curve_name"]},
            config,
        )["curve_out"]
        written.append({
            "curve_id": saved["curve_id"],
            "curve_name": saved["curve_name"],
            "unit": saved["unit"],
            "measurement": saved.get("measurement"),
        })
    return written


def curve_names_for_mode(mode: str, prefix: str = "") -> list[str]:
    """Curve names a run with this mode will attempt to write."""
    requested = str(mode or "RT").upper()
    tags = [tag for tag in ("R", "T") if requested == "RT" or tag == requested]
    return [
        f"{prefix}{name.format(mode=tag)}"
        for tag in tags
        for name, *_ in CURVE_SPECS
    ]


# --------------------------------------------------------------------------
# Projection encoding (for the lab's depth x slowness image)
# --------------------------------------------------------------------------


def downsample_profiles(profile: np.ndarray, max_rows: int) -> tuple[np.ndarray, np.ndarray]:
    """Max-pool a depth × slowness profile to at most ``max_rows`` rows.

    Max pooling (not mean) because a thin high-coherence streak is exactly what
    the eye is looking for; averaging would erase it.
    """
    array = np.asarray(profile, dtype=np.float32)
    n = array.shape[0]
    if n <= max_rows or max_rows <= 0:
        return array, np.arange(n)
    edges = np.linspace(0, n, max_rows + 1).astype(int)
    pooled = np.empty((max_rows, array.shape[1]), dtype=np.float32)
    centres = np.empty(max_rows, dtype=np.int64)
    for row in range(max_rows):
        start, stop = edges[row], max(edges[row] + 1, edges[row + 1])
        chunk = array[start:stop]
        finite = np.isfinite(chunk)
        has_any = finite.any(axis=0)
        # -inf keeps the max well defined without a nanmax all-NaN warning.
        best = np.max(np.where(finite, chunk, -np.inf), axis=0)
        pooled[row] = np.where(has_any, best, np.nan)
        centres[row] = (start + stop - 1) // 2
    return pooled, centres


def projection_payload(
    run: dict[str, Any],
    mode: str,
    max_rows: int = 800,
    depth_window: tuple[float | None, float | None] | None = None,
) -> dict[str, Any]:
    """Compact, JSON-safe depth × slowness image for the lab canvas."""
    block = run.get(str(mode).upper())
    if block is None:
        raise ValueError(f"No {mode} products in this run.")
    profile = np.asarray(block["profile"], dtype=np.float32)
    depth = np.asarray(run["depth_m"], dtype=float)
    if depth_window is not None:
        lo, hi = _window_indices(depth, depth_window)
        profile = profile[lo:hi]
        depth = depth[lo:hi]
    if profile.size == 0:
        raise ValueError("The requested projection window is empty.")

    pooled, centres = downsample_profiles(profile, max_rows)
    finite = np.isfinite(pooled)
    scaled = np.where(finite, np.clip(pooled, 0.0, 1.0) * 255.0, 0.0).astype(np.uint8)
    return {
        "mode": str(mode).upper(),
        "shape": [int(pooled.shape[0]), int(pooled.shape[1])],
        "depth_m": depth[centres].astype(float).tolist(),
        "slowness": np.asarray(run["slowness"], dtype=float).tolist(),
        "values_b64": _b64(scaled),
        "valid_b64": _b64(finite.astype(np.uint8)),
        "encoding": "uint8_base64",
        "vmin": 0.0,
        "vmax": 1.0,
    }


def _b64(array: np.ndarray) -> str:
    import base64

    return base64.b64encode(np.ascontiguousarray(array).tobytes()).decode("ascii")


def _window_indices(
    depth: np.ndarray, window: tuple[float | None, float | None]
) -> tuple[int, int]:
    low, high = window
    lo = 0 if low is None else int(np.searchsorted(depth, float(low), side="left"))
    hi = depth.size if high is None else int(np.searchsorted(depth, float(high), side="right"))
    return max(0, lo), max(0, min(hi, depth.size))


# --------------------------------------------------------------------------
# Direct uploads (analysis without a vault commit)
# --------------------------------------------------------------------------

UPLOAD_DIRNAME = "_uploads"


def upload_directory(project_path: str) -> str:
    return os.path.join(project_path, "acoustic_cache", UPLOAD_DIRNAME)


def store_upload(project_path: str, filename: str, content: bytes) -> dict[str, Any]:
    """Persist an uploaded DLIS under the project and return a handle.

    The Sonic Lab can analyse a file before anyone decides it belongs in the
    vault. Uploads live beside the waveform caches and are keyed by a token, so
    they never collide with a vault ``file_id``.
    """
    import uuid

    if not content:
        raise AcousticStoreError("The uploaded file is empty.")
    safe_name = os.path.basename(str(filename or "upload.dlis")).replace("\x00", "")
    if not safe_name:
        raise AcousticStoreError("The uploaded file needs a name.")
    token = f"upl_{uuid.uuid4().hex[:16]}"
    directory = os.path.join(upload_directory(project_path), token)
    os.makedirs(directory, exist_ok=True)
    path = os.path.join(directory, safe_name)
    with open(path, "wb") as handle:
        handle.write(content)
    return {
        "temp_id": token,
        "path": path,
        "file_name": safe_name,
        "file_size": len(content),
        "well_id": None,
    }


def resolve_upload(project_path: str, temp_id: str) -> dict[str, Any]:
    """Locate a previously uploaded file by its token."""
    token = os.path.basename(str(temp_id or ""))
    if not token.startswith("upl_"):
        raise AcousticStoreError(f"Unknown upload token: {temp_id!r}")
    directory = os.path.join(upload_directory(project_path), token)
    if not os.path.isdir(directory):
        raise AcousticStoreError(
            "That upload is no longer available. Upload the file again."
        )
    for name in sorted(os.listdir(directory)):
        path = os.path.join(directory, name)
        if os.path.isfile(path):
            return {
                "file_id": token,
                "temp_id": token,
                "well_id": None,
                "file_name": name,
                "path": path,
                "file_type": os.path.splitext(name)[1].lstrip(".").lower() or "dlis",
            }
    raise AcousticStoreError("That upload is empty. Upload the file again.")


def resolve_source(
    conn,
    project_path: str,
    *,
    vault_file_id: str | None = None,
    temp_id: str | None = None,
) -> dict[str, Any]:
    """Resolve exactly one of a vault file or an upload to a readable path."""
    if vault_file_id and temp_id:
        raise AcousticStoreError("Pass either a vault file or an upload, not both.")
    if temp_id:
        return resolve_upload(project_path, temp_id)
    if vault_file_id:
        return resolve_vault_source(conn, vault_file_id, project_path)
    raise AcousticStoreError("Choose a DLIS file first.")


def open_cache_for_source(
    conn,
    project_path: str,
    *,
    vault_file_id: str | None = None,
    temp_id: str | None = None,
    frame: str = DEFAULT_FRAME,
    waveform_channel: str = DEFAULT_WAVEFORM_CHANNEL,
    depth_channel: str | None = None,
    dt_us: float = DEFAULT_DT_US,
    ref_receiver: int = DEFAULT_REF_RECEIVER,
    force: bool = False,
    progress: Progress | None = None,
) -> tuple[AcousticCache, dict[str, Any]]:
    """Resolve a vault file or upload, build/reuse its cache, and open it."""
    source = resolve_source(
        conn, project_path, vault_file_id=vault_file_id, temp_id=temp_id
    )
    directory = cache_dir(project_path, source["file_id"])
    manifest = ensure_cache(
        source["path"],
        directory,
        frame=frame,
        waveform_channel=waveform_channel,
        depth_channel=depth_channel,
        dt_us=dt_us,
        ref_receiver=ref_receiver,
        force=force,
        progress=progress,
    )
    cache = load_cache(directory)
    return cache, {**source, "cache_dir": directory, "manifest": manifest}


# --------------------------------------------------------------------------
# Lab payloads
# --------------------------------------------------------------------------


def _b64_bytes(raw: bytes) -> str:
    import base64

    return base64.b64encode(raw).decode("ascii")


def encode_array(array: np.ndarray, dtype: str = "int16") -> dict[str, Any]:
    """Base64 little-endian payload, shape included so the client can rebuild."""
    values = np.ascontiguousarray(np.asarray(array).astype(dtype))
    return {
        "shape": [int(size) for size in values.shape],
        "dtype": dtype,
        "encoding": "base64_le",
        "data_b64": _b64_bytes(values.astype(values.dtype.newbyteorder("<")).tobytes()),
    }


def section_payload(
    cache: AcousticCache,
    index: int,
    *,
    n_depths: int = 21,
    stride: int = 1,
    align: bool = False,
) -> dict[str, Any]:
    """Raw gathers around one depth for the wiggle display.

    ``align`` re-references each trace to its own first break so the moveout
    straightens; that is a display aid, never a processing input.
    """
    n_depths = max(1, int(n_depths))
    stride = max(1, int(stride))
    half = n_depths // 2
    lo = max(0, index - half)
    hi = min(cache.n_levels, lo + n_depths)
    lo = max(0, hi - n_depths)
    block = np.array(cache.waveforms[lo:hi], dtype=np.float64)
    if stride > 1:
        block = block[:, :, ::stride]
    if align:
        engine = STCEngine(cache.geometry(), STCParams())
        anchors = [engine.anchor(block[row]) for row in range(block.shape[0])]
        finite = [value for value in anchors if np.isfinite(value)]
        if finite:
            reference = float(np.median(finite))
            sample_us = float(cache.dt_us) * stride
            for row, anchor in enumerate(anchors):
                if not np.isfinite(anchor):
                    continue
                shift = int(round((reference - anchor) / sample_us))
                if not shift:
                    continue
                moved = np.roll(block[row], shift, axis=1)
                if shift > 0:
                    moved[:, :shift] = 0.0
                else:
                    moved[:, shift:] = 0.0
                block[row] = moved
    return {
        "index": int(index),
        "depth_m": [float(value) for value in np.asarray(cache.depth_m[lo:hi])],
        "dt_us": float(cache.dt_us) * stride,
        "n_receivers": int(cache.n_receivers),
        "sp_m": [float(value) for value in cache.sp_m],
        "traces": encode_array(block, "float32"),
    }


def map_payload(
    cache: AcousticCache,
    params: STCParams,
    index: int,
    mode: str = "R",
) -> dict[str, Any]:
    """One depth's full slowness-time coherence map (236 x 44 by default)."""
    mode = str(mode or "R").upper()
    if mode not in ("R", "T"):
        raise ValueError("Show either the receiver (R) or transmitter (T) map.")
    engine = STCEngine(cache.geometry(), params)
    if mode == "R":
        coherence = receiver_map(engine, engine.filter_gather(np.asarray(cache.waveforms[index])))
    else:
        shot_maps = {}
        anchors = {}
        start, rel = engine.centered_subarray()
        nrsa = int(params.nrsa)
        half = int(params.nshots) // 2
        for j in range(index - half, index + half + 1):
            if not 0 <= j < cache.n_levels:
                continue
            frame = engine.filter_gather(np.asarray(cache.waveforms[j]))
            anchors[j] = engine.anchor(frame)
            shot_maps[j] = engine.stc_map(frame, start, nrsa, rel)
        stacked = transmitter_stack(engine, shot_maps, anchors, index, cache.n_levels)
        if stacked is None:
            raise ValueError(
                "No transmitter-mode map here: too few usable shots in the "
                "±3 depth window."
            )
        coherence = stacked
    # STC maps are (slowness, time). The lab draws time on Y and slowness on X,
    # so transpose here: a row-major (time, slowness) image needs no client-side
    # re-indexing and keeps the payload self-describing.
    image = np.ascontiguousarray(np.asarray(coherence, dtype=np.float32).T)
    return {
        "mode": mode,
        "depth_m": float(cache.depth_m[index]),
        "index": int(index),
        "slowness": [float(value) for value in engine.slowness],
        "times": [float(value) for value in engine.times],
        "inband": [bool(value) for value in engine.inband],
        "map": encode_array(image, "float32"),
    }


def picks_payload(
    run: dict[str, Any],
    mode: str,
    *,
    depth_min: float | None = None,
    depth_max: float | None = None,
    max_points: int = 20000,
) -> dict[str, Any]:
    """Pick log for one mode, optionally windowed, ready for a table or plot."""
    block = run.get(str(mode).upper())
    if block is None:
        raise ValueError(f"No {mode} products in this run.")
    depth = np.asarray(run["depth_m"], dtype=float)
    lo, hi = _window_indices(depth, (depth_min, depth_max))
    picks = block["picks"]
    n = hi - lo
    step = max(1, int(np.ceil(n / max(1, int(max_points)))))
    selection = slice(lo, hi, step)

    def series(name: str) -> list[float | None]:
        values = np.asarray(picks[name], dtype=float)[selection]
        return [float(value) if np.isfinite(value) else None for value in values]

    return {
        "mode": str(mode).upper(),
        "depth_m": depth[selection].astype(float).tolist(),
        "stride": int(step),
        "count": int(depth[selection].size),
        "P": series("P"),
        "S": series("S"),
        "P_coh": series("P_coh"),
        "S_coh": series("S_coh"),
        "P_tau": series("P_tau"),
        "S_tau": series("S_tau"),
        "P_despiked": series("P_despiked"),
        "S_despiked": series("S_despiked"),
    }


def vendor_payload(
    cache: AcousticCache,
    *,
    depth_min: float | None = None,
    depth_max: float | None = None,
) -> dict[str, Any]:
    """Vendor slowness curves for comparison. Never feeds a pick."""
    lo, hi = cache.depth_indices(depth_min, depth_max)
    depth = np.asarray(cache.depth_m[lo:hi], dtype=float)
    curves = {}
    for name, values in (cache.vendor or {}).items():
        array = np.asarray(values[lo:hi], dtype=float)
        curves[name] = [
            float(value) if np.isfinite(value) else None for value in array
        ]
    return {
        "depth_m": [float(value) for value in depth],
        "curves": curves,
        "unit": "us/ft",
    }
