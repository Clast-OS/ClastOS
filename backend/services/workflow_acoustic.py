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
    MstcBoundaryError,
    MstcStack,
    MstcWaveformSet,
    STCEngine,
    STCParams,
    gather_mstc_stack,
    reduce_map,
    track,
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

#: Browser group every Sonic Lab / STC output is saved under. Curves stay in
#: their dataset; the group is the named sub-folder the project browser shows
#: (dataset → SONIC_LAB → curves). Set on the persist path so every writer
#: (lab run, lab commit, workflow node) carries it without caller discipline.
SONIC_LAB_GROUP = "SONIC_LAB"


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
        "source_kind": "vault",
    }


def resolve_dataset_source(conn, dataset_id: str) -> dict[str, Any]:
    """Locate a dataset whose waveforms are already stored in the project DB.

    Database sources have no file on disk: the Sonic Lab bridge rebuilds the
    cache contract from ``waveform_channels`` instead of reading a DLIS. The
    identity returned here matches the vault/upload shape so every route and
    job can carry one source dict.
    """
    row = conn.execute(
        "SELECT d.dataset_id, d.dataset_name, d.well_id, w.well_name"
        " FROM datasets d JOIN wells w ON w.well_id = d.well_id"
        " WHERE d.dataset_id = ? AND d.is_active = TRUE AND w.is_active = TRUE",
        [dataset_id],
    ).fetchone()
    if not row:
        raise AcousticStoreError(
            "That dataset is not in the open project, or it has been removed."
        )
    return {
        # A dataset key can never collide with a vault ``file_id``; the prefix
        # keeps that explicit where a source dict is logged or labelled.
        "file_id": f"dataset:{row[0]}",
        "dataset_id": str(row[0]),
        "well_id": str(row[2]) if row[2] else None,
        "well_name": str(row[3] or ""),
        "file_name": str(row[1]),
        "path": None,
        "file_type": "dataset",
        "source_kind": "database",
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
        "Load a SonicScanner monopole DLIS (WFA3_MONO, 13 receivers) for this "
        "well first."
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
            if name in ("filt_len", "nrsa", "nshots"):
                values[name] = int(raw)
            else:
                values[name] = float(raw)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"STC parameter '{name}' must be a number.") from exc
    return STCParams(**values)


# --------------------------------------------------------------------------
# Run
# --------------------------------------------------------------------------


def _mstc_volume(cache: AcousticCache) -> MstcWaveformSet:
    """Expose the cache as the Figure 54/55 waveform volume."""
    return MstcWaveformSet(
        np.asarray(cache.waveforms),
        depths_m=np.asarray(cache.depth_m, dtype=float),
        spacing_m=np.asarray(cache.sp_m, dtype=float),
    )


def _mstc_start_receiver(cache: AcousticCache, params: STCParams) -> int:
    """Use one deterministic, centred physical receiver sub-array.

    The lab has no receiver-window control.  Centring keeps the selected NRSA
    aperture symmetric about the tool's reference receiver, and, critically,
    makes the same physical receiver trajectory serve both Figure 54 and
    Figure 55.  This is a one-based index because the MSTC contract uses tool
    receiver labels rather than Python offsets.
    """
    return (int(cache.n_receivers) - int(params.nrsa)) // 2 + 1


def _mstc_map(
    engine: STCEngine,
    volume: MstcWaveformSet,
    cache: AcousticCache,
    params: STCParams,
    mode: str,
    depth_index: int,
):
    """Build and average the complete Figure 54 or 55 NRSA² stack."""
    stack = gather_mstc_stack(
        volume,
        mode,
        int(params.nrsa),
        _mstc_start_receiver(cache, params),
        depth_index=depth_index,
    )
    maps = [
        engine.stc_map(
            engine.filter_gather(gather.matrix),
            0,
            gather.nrsa,
            gather.relative_offsets_ft,
        )
        for gather in stack.gathers
    ]
    coherence = np.mean(np.stack(maps, axis=0), axis=0).astype(np.float32)
    return coherence, stack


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
    return only the reduced products. The chunk needs a frame halo at least
    half the widest user-chosen stack window, which it filters itself —
    filtering is a pure function of the raw gather, so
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

    r_profile = np.full((n, ns), np.nan, dtype=np.float32) if want_r else None
    r_tau = np.zeros((n, ns), dtype=np.int16) if want_r else None
    t_profile = np.full((n, ns), np.nan, dtype=np.float32) if want_t else None
    t_tau = np.zeros((n, ns), dtype=np.int16) if want_t else None
    t_valid = np.zeros(n, dtype=bool) if want_t else None

    volume = _mstc_volume(cache)
    if want_r:
        central_midpoint = _mstc_start_receiver(cache, params) - 1 + int(params.nrsa) // 2
        r_depth_m = (
            np.asarray(cache.depth_m[lo:hi], dtype=float)
            + float(np.asarray(cache.sp_m, dtype=float)[central_midpoint])
        )
    else:
        r_depth_m = None
    # A boundary has no valid transmitter aperture. Keep its nominal level
    # depth alongside the all-NaN product so axis consumers remain aligned;
    # valid cells are replaced by the Figure 55 transmitter midpoint below.
    t_depth_m = np.asarray(cache.depth_m[lo:hi], dtype=float).copy() if want_t else None

    started = time.time()

    def check_cancel() -> None:
        if cancel is not None and cancel.is_set():
            raise AcousticCancelled("The acoustic run was cancelled.")

    for offset, di in enumerate(range(lo, hi)):
        check_cancel()

        # Figure 54: NRSA moving receiver sub-arrays at NRSA tool positions.
        # The resulting NRSA² trace measurements are combined as map stack.
        if want_r:
            try:
                coherence, stack = _mstc_map(engine, volume, cache, params, "R", di)
            except MstcBoundaryError:
                pass
            else:
                profile, tau = reduce_map(coherence, engine.inband)
                r_profile[offset] = profile
                r_tau[offset] = tau
                r_depth_m[offset] = stack.z_out_m

        if want_t:
            # Figure 55: NRSA receiver sub-arrays collected at NRSA separate
            # transmitter positions. The NRSA² traces are combined as map
            # stack; no anchor alignment or fallback changes the geometry.
            try:
                coherence, stack = _mstc_map(engine, volume, cache, params, "T", di)
            except MstcBoundaryError:
                pass
            else:
                profile, tau = reduce_map(coherence, engine.inband)
                t_profile[offset] = profile
                t_tau[offset] = tau
                t_depth_m[offset] = stack.z_out_m
                t_valid[offset] = True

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
        "r_depth_m": r_depth_m,
        "t_profile": t_profile,
        "t_tau": t_tau,
        "t_depth_m": t_depth_m,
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
            "depth_m": products["r_depth_m"],
            "picks": logs,
            "gap_stats": {"P": stats_p, "S": stats_s},
        }
    if products["t_profile"] is not None:
        logs, stats_p, stats_s = track(products["t_profile"], products["t_tau"], engine)
        run["T"] = {
            "profile": products["t_profile"],
            "tau": products["t_tau"],
            "depth_m": products["t_depth_m"],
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
        difference = r_block["picks"]["P"] - _resample_at_depth(
            t_block["depth_m"], t_block["picks"]["P"], r_block["depth_m"]
        )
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


def _resample_at_depth(
    source_depth_m: np.ndarray,
    source_values: np.ndarray,
    target_depth_m: np.ndarray,
) -> np.ndarray:
    """Linearly compare values only after placing them at physical depth."""
    source_depth = np.asarray(source_depth_m, dtype=float)
    source = np.asarray(source_values, dtype=float)
    target = np.asarray(target_depth_m, dtype=float)
    valid = np.isfinite(source_depth) & np.isfinite(source)
    if int(valid.sum()) < 2:
        return np.full(target.shape, np.nan, dtype=float)
    x = source_depth[valid]
    y = source[valid]
    output = np.interp(target, x, y)
    return np.where((target >= x[0]) & (target <= x[-1]), output, np.nan)


def _vendor_comparison(run: dict[str, Any], cache: AcousticCache) -> dict[str, Any]:
    """QC comparison against vendor slowness. Never feeds a pick."""
    out: dict[str, Any] = {}
    pairs = (("R", "dtco"), ("T", "dtco"), ("R", "dtsm"), ("T", "dtsm"))
    for mode, vendor_name in pairs:
        block = run.get(mode)
        vendor = cache.vendor.get(vendor_name)
        if block is None or vendor is None:
            continue
        reference = _resample_at_depth(
            cache.depth_m,
            vendor,
            block.get("depth_m", run["depth_m"]),
        )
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
    curves: list[dict[str, Any]] = []

    for tag in ("R", "T"):
        block = run.get(tag)
        if block is None:
            continue
        depth = [float(value) for value in np.asarray(block.get("depth_m", run["depth_m"]), dtype=float)]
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
        difference = r_block["picks"]["P"] - _resample_at_depth(
            t_block["depth_m"], t_block["picks"]["P"], r_block["depth_m"]
        )
        r_depth = [float(value) for value in np.asarray(r_block["depth_m"], dtype=float)]
        tolerance = float(run["params"].rt_tol)
        flag = np.where(np.isfinite(difference), (np.abs(difference) > tolerance).astype(float), np.nan)
        curves.append({
            "well_id": str(well_id),
            "dataset_id": None,
            "source_curve_id": None,
            "curve_name": f"{prefix}STC_RT_DIFF",
            "unit": "us/ft",
            "measurement": None,
            "depth": r_depth,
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
            "depth": r_depth,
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

    Outputs always land in the ``SONIC_LAB`` browser group. When
    ``output_config['dataset_id']`` names the dataset the waveforms came from
    (the Sonic Lab's database sources), the curves are saved into that same
    dataset; otherwise ``target=None`` is the get-or-create path: the first
    curve creates the dataset, the rest reuse it by name.
    """
    from services.workflow_curve_output import save_curve_output

    config = {
        "target": None,
        "dataset_name": "Sonic STC",
        "on_conflict": "overwrite",
        "curve_group": SONIC_LAB_GROUP,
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
    depth = np.asarray(block.get("depth_m", run["depth_m"]), dtype=float)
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
    dataset_id: str | None = None,
) -> dict[str, Any]:
    """Resolve exactly one of a vault file, an upload, or a database dataset."""
    chosen = [bool(vault_file_id), bool(temp_id), bool(dataset_id)]
    if sum(chosen) > 1:
        raise AcousticStoreError(
            "Choose one waveform source: a vault file, an upload, or a dataset "
            "already loaded in the project, not several."
        )
    if temp_id:
        return {**resolve_upload(project_path, temp_id), "source_kind": "upload"}
    if dataset_id:
        return resolve_dataset_source(conn, dataset_id)
    if vault_file_id:
        return resolve_vault_source(conn, vault_file_id, project_path)
    raise AcousticStoreError(
        "Choose a waveform source first: a DLIS file, an upload, or waveforms "
        "already loaded in the project database."
    )


_DB_WAVEFORM_CACHE: dict[tuple[str, str | None, float, int, str | None], "AcousticCache"] = {}
_DB_WAVEFORM_CACHE_LOCK = threading.RLock()


def open_cache_for_source(
    conn,
    project_path: str,
    *,
    vault_file_id: str | None = None,
    temp_id: str | None = None,
    dataset_id: str | None = None,
    frame: str = DEFAULT_FRAME,
    waveform_channel: str | None = None,
    depth_channel: str | None = None,
    dt_us: float = DEFAULT_DT_US,
    ref_receiver: int = DEFAULT_REF_RECEIVER,
    force: bool = False,
    progress: Progress | None = None,
    materialize: bool = False,
) -> tuple[AcousticCache, dict[str, Any]]:
    """Resolve a source, build/reuse its cache when needed, and open it.

    Vault files and uploads are extracted to an on-disk cache; a database
    dataset is rebuilt in memory from its stored ``waveform_channels`` rows.
    """
    source = resolve_source(
        conn,
        project_path,
        vault_file_id=vault_file_id,
        temp_id=temp_id,
        dataset_id=dataset_id,
    )
    if source["source_kind"] == "database":
        from services.waveform_lab import waveform_cache_from_dataset
        from services.acoustic_store import cache_dir as _cache_dir, load_cache as _load_cache, _write_manifest

        # Rebuilding the cache reads every stored sample from DuckDB. Keep a
        # process-local copy keyed by dataset/channel/geometry so repeated
        # display and map requests do not re-read or block on the database.
        version = None
        try:
            row = conn.execute(
                "SELECT max(date_loaded) FROM waveform_channels "
                "WHERE dataset_id = ? AND is_active = TRUE",
                [source["dataset_id"]],
            ).fetchone()
            version = None if row is None else row[0]
        except Exception:
            version = None
        key = (
            str(source["dataset_id"]),
            waveform_channel,
            float(dt_us),
            int(ref_receiver),
            None if version is None else str(version),
        )
        with _DB_WAVEFORM_CACHE_LOCK:
            cache = _DB_WAVEFORM_CACHE.get(key)
            if cache is None:
                cache = waveform_cache_from_dataset(
                    conn,
                    source["dataset_id"],
                    channel_name=waveform_channel,
                    dt_us=dt_us,
                    ref_receiver=ref_receiver,
                )
                # Keep a modest number of datasets in memory; evict the oldest.
                if len(_DB_WAVEFORM_CACHE) >= 8:
                    oldest = next(iter(_DB_WAVEFORM_CACHE))
                    _DB_WAVEFORM_CACHE.pop(oldest, None)
                _DB_WAVEFORM_CACHE[key] = cache

        # For a run, materialise the in-memory cache to disk so the worker pool
        # can mmap it in separate processes instead of staying single-threaded.
        if materialize:
            directory = _cache_dir(project_path, f"dataset_{source['dataset_id']}_{cache.manifest.get('waveform_channel')}")
            os.makedirs(directory, exist_ok=True)
            np.save(os.path.join(directory, "waveforms.npy"), np.ascontiguousarray(cache.waveforms), allow_pickle=False)
            np.save(os.path.join(directory, "depth_m.npy"), np.ascontiguousarray(cache.depth_m), allow_pickle=False)
            _write_manifest(directory, cache.manifest)
            cache = _load_cache(directory)
            return cache, {**source, "cache_dir": directory, "manifest": cache.manifest}

        return cache, {**source, "cache_dir": "", "manifest": cache.manifest}

    directory = cache_dir(project_path, source["file_id"])
    manifest = ensure_cache(
        source["path"],
        directory,
        frame=frame,
        waveform_channel=waveform_channel or DEFAULT_WAVEFORM_CHANNEL,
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
    """One exact Figure 54 or Figure 55 coherence map at a selected level."""
    mode = str(mode or "R").upper()
    if mode not in ("R", "T"):
        raise ValueError("Show either the receiver (R) or transmitter (T) map.")
    engine = STCEngine(cache.geometry(), params)
    if not 0 <= int(index) < cache.n_levels:
        raise ValueError(f"Depth index {index} is outside the loaded waveform range.")
    coherence, stack = _mstc_map(
        engine,
        _mstc_volume(cache),
        cache,
        params,
        mode,
        int(index),
    )
    # STC maps are (slowness, time). The lab draws slowness on Y and time on
    # X, and the payload is row-major, so transpose to (time, slowness): the
    # frontend then reads values[ti * ns + si] with no client-side re-indexing
    # and the payload stays self-describing.
    image = np.ascontiguousarray(np.asarray(coherence, dtype=np.float32).T)
    return {
        "mode": mode,
        "depth_m": float(stack.z_out_m),
        "input_depth_m": float(cache.depth_m[index]),
        "index": int(index),
        "slowness": [float(value) for value in engine.slowness],
        "times": [float(value) for value in engine.times],
        "inband": [bool(value) for value in engine.inband],
        "geometry": {
            "nrsa": int(stack.nrsa),
            "measurement_count": int(stack.measurement_count),
            "receiver_subarrays": [
                [int(value) for value in receiver_indices]
                for receiver_indices in stack.receiver_subarrays
            ],
            "firing_depths_m": [float(value) for value in stack.firing_depths_m],
            "output_depth_m": float(stack.z_out_m),
        },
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
    depth = np.asarray(block.get("depth_m", run["depth_m"]), dtype=float)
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
