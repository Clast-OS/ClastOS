"""Acoustic workflow nodes: Acoustic Formatter and STC processing.

The formatter is deliberately not a file picker. ClastOS already loads DLIS
files through the normal data-loading path, so the formatter takes the well in
scope, finds the DLIS that was committed for it, and checks both the tool
metadata and the waveform arrays actually present before building the cache.

Two nodes rather than one because they fail for different reasons and are
useful apart: formatting is a data-prep step whose output can be inspected
(and reused) before committing to a processing parameter set.

The heavy work never runs on the request thread. ``acoustic_stc`` submits a job
and returns a handle; the Sonic Lab and the workflow node therefore share one
implementation and one queue. Set ``execution: "sync"`` when a downstream node
must consume the curve inside the same run.
"""
from __future__ import annotations

from typing import Any

from services import acoustic_jobs
from services.loading_service import resolve_project
from services.workflow_acoustic import (
    curve_dicts,
    open_waveform_cache,
    params_from_config,
    persist_curves,
    run_stc,
    scope_dataset_ids,
    scope_wells,
    select_acoustic_source,
)
from workflow.defs import NodeDef, PortDef

FORMAT_SKILL = (
    "Format the sonic waveforms already loaded for the well in scope. Finds the "
    "source DLIS through the well's loaded dataset, detects the acoustic tool "
    "and the waveform channels present, and rejects files whose tool or array "
    "geometry the monopole STC kernel cannot process. Builds the int16 waveform "
    "cache once and records a sha256 so a changed source re-extracts."
)

STC_SKILL = (
    "Estimate compressional and shear slowness from sonic waveforms with "
    "slowness-time coherence. Receiver mode averages seven overlapping "
    "subarray maps per depth; transmitter mode stacks a +-3 shot window after "
    "aligning first-break anchors. Picks pass coherence, mud-slowness, and "
    "intercept-causality gates; rejected depths are counted by reason. Runs "
    "asynchronously by default and writes versioned curves on completion."
)


# --------------------------------------------------------------------------
# Format
# --------------------------------------------------------------------------


def execute_format(conn, config: dict[str, Any], inputs: dict[str, Any], _output_config):
    """Turn the well's loaded DLIS into the waveform handle the STC node reads."""
    scope = inputs.get("scope")
    wells = scope_wells(scope)
    if not wells:
        raise ValueError(
            "Connect a Scope node and select the well whose sonic DLIS is "
            "already loaded. The Acoustic Formatter runs after data loading; "
            "it does not open a file picker."
        )
    if len(wells) > 1:
        names = ", ".join(item["well_name"] for item in wells[:4])
        if len(wells) > 4:
            names += f", and {len(wells) - 4} more"
        raise ValueError(
            f"The Acoustic Formatter processes one well at a time, but the "
            f"scope matched {len(wells)} wells ({names}). Narrow the scope to "
            f"one well."
        )

    well = wells[0]
    project_path = resolve_project(config.get("projectPath"))
    source = select_acoustic_source(
        conn, project_path, well, config, scope_dataset_ids(scope)
    )
    capability = source["capability"]
    cache, extracted = open_waveform_cache(
        conn,
        source["file_id"],
        project_path,
        frame=capability["frame"],
        waveform_channel=capability["channel"],
        depth_channel=config.get("depthChannel") or None,
        dt_us=_number(config.get("sampleIntervalUs"), 10.0),
        ref_receiver=int(_number(config.get("refReceiver"), 6)),
        force=bool(config.get("forceReextract")),
    )
    manifest = extracted["manifest"]
    for key in ("n_levels", "n_receivers", "n_samples"):
        if manifest.get(key) is None:
            raise ValueError(
                f"The acoustic cache manifest is missing '{key}'. "
                f"Re-extract the DLIS to rebuild it."
            )

    tool = capability.get("tool") or {}
    handle = {
        "cache_dir": extracted["cache_dir"],
        "file_id": extracted["file_id"],
        "file_name": extracted["file_name"],
        "well_id": well["well_id"],
        "well_name": well["well_name"],
        "dataset_id": source.get("dataset_id"),
        "dataset_name": source.get("dataset_name"),
        "tool_name": tool.get("name"),
        "tool_description": _tool_label(tool),
        "tool_family": capability.get("family")
        or "SonicScanner (inferred from channel geometry)",
        "frame": manifest.get("frame") or capability["frame"],
        "waveform_channel": manifest.get("waveform_channel") or capability["channel"],
        "depth_channel": manifest.get("depth_channel"),
        "n_levels": int(manifest["n_levels"]),
        "n_receivers": int(manifest["n_receivers"]),
        "n_samples": int(manifest["n_samples"]),
        "dt_us": float(manifest["dt_us"]),
        "depth_min_m": manifest.get("depth_min_m"),
        "depth_max_m": manifest.get("depth_max_m"),
        "vendor_channels": list((manifest.get("vendor_channels") or {}).keys()),
        "manifest": manifest,
    }
    cache.close()

    summary = {
        "well_id": well["well_id"],
        "well_name": well["well_name"],
        "file_id": handle["file_id"],
        "file_name": handle["file_name"],
        "vault_well_id": extracted.get("well_id"),
        "dataset_id": handle["dataset_id"],
        "dataset_name": handle["dataset_name"],
        "tool_name": handle["tool_name"],
        "tool_description": handle["tool_description"],
        "tool_source": "metadata" if capability.get("family") else "geometry",
        "frame": handle["frame"],
        "waveform_channel": handle["waveform_channel"],
        "available_channels": [
            item["name"] for item in capability.get("waveform_channels") or []
        ],
        "n_levels": handle["n_levels"],
        "n_receivers": handle["n_receivers"],
        "n_samples": handle["n_samples"],
        "depth_min_m": handle["depth_min_m"],
        "depth_max_m": handle["depth_max_m"],
        "vendor_channels": handle["vendor_channels"],
        "cache_dir": handle["cache_dir"],
        "extract_seconds": manifest.get("extract_seconds"),
        "considered": [
            {
                key: item.get(key)
                for key in (
                    "file_name", "dataset_name", "tool", "frame",
                    "channel", "supported", "reason",
                )
            }
            for item in source.get("considered") or []
        ],
    }
    return {"waveform": handle, "summary": summary}


# --------------------------------------------------------------------------
# STC
# --------------------------------------------------------------------------


def execute_stc(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    handle = inputs.get("waveform")
    if not isinstance(handle, dict) or not handle.get("cache_dir"):
        raise ValueError(
            "Connect an Acoustic Formatter node to the STC node's waveform input."
        )
    well_id = handle.get("well_id")
    if not well_id:
        raise ValueError(
            "The waveform input has no well attached, so the STC curves cannot "
            "be written. Run the Acoustic Formatter and wire its waveform "
            "output into this node."
        )

    mode = str(config.get("mode") or "RT").upper()
    params = params_from_config(config)
    depth_range = _depth_range(config, handle)
    dataset_name = str(config.get("datasetName") or "Sonic STC")
    prefix = str(config.get("curveName") or "")
    write_enabled = bool(config.get("writeEnabled", True))
    execution = str(config.get("execution") or "async").lower()

    if execution == "sync":
        return _run_sync(
            conn, handle, params, mode, depth_range, well_id, prefix,
            dataset_name, write_enabled, output_config,
        )
    return _run_async(
        handle, params, mode, depth_range, well_id, dataset_name, write_enabled,
    )


def _run_sync(
    conn,
    handle: dict[str, Any],
    params,
    mode: str,
    depth_range,
    well_id: str,
    prefix: str,
    dataset_name: str,
    write_enabled: bool,
    output_config: dict[str, Any],
):
    from services.acoustic_store import load_cache

    cache = load_cache(handle["cache_dir"])
    run = run_stc(cache, params, mode, depth_range)
    written = []
    if write_enabled:
        written = persist_curves(
            conn, run, str(well_id), {"dataset_name": dataset_name, **(output_config or {})}
        )
    cache.close()

    curves = curve_dicts(run, str(well_id), prefix=prefix)
    primary_p, primary_c = _primary_curves(curves, mode)
    summary = {
        **run["summary"],
        "job_id": None,
        "status": "done",
        "execution": "sync",
        "curves": written,
        "dataset_name": dataset_name if write_enabled else None,
    }
    return {
        "slowness": primary_p,
        "coherence": primary_c,
        "projection": _projection_handle(handle, run, mode, job_id=None),
        "summary": summary,
    }


def _run_async(
    handle: dict[str, Any],
    params,
    mode: str,
    depth_range,
    well_id: str,
    dataset_name: str,
    write_enabled: bool,
):
    job_id = acoustic_jobs.submit(
        handle["cache_dir"],
        params,
        mode,
        depth_range,
        label=f"STC {mode} · {handle.get('file_name') or ''}".strip(),
        well_id=str(well_id),
        write_curves=write_enabled,
        output_config={"dataset_name": dataset_name},
    )
    return {
        "slowness": None,
        "coherence": None,
        "projection": {
            "kind": "acoustic_map",
            "job_id": job_id,
            "cache_dir": handle["cache_dir"],
            "well_id": str(well_id),
            "mode": mode,
            "depth_min_m": depth_range[0] if depth_range else handle.get("depth_min_m"),
            "depth_max_m": depth_range[1] if depth_range else handle.get("depth_max_m"),
            "status": "running",
        },
        "summary": {
            "job_id": job_id,
            "status": "running",
            "execution": "async",
            "mode": mode,
            "note": (
                "STC is running in the background. Poll /sonic/job/{job_id}; "
                "curves appear in the target dataset when it finishes."
            ),
        },
    }


def _primary_curves(curves: list[dict[str, Any]], mode: str) -> tuple[dict | None, dict | None]:
    """Pick the compressional curve (and its coherence) to expose as the port."""
    tag = "T" if str(mode).upper() == "T" else "R"
    wanted = f"STC_P_{tag}"
    coherence = f"STC_P_COH_{tag}"
    primary = next((c for c in curves if c["curve_name"] == wanted), None)
    partner = next((c for c in curves if c["curve_name"] == coherence), None)
    return primary, partner


def _projection_handle(handle: dict[str, Any], run: dict[str, Any], mode: str, job_id: str | None) -> dict:
    depth = run["depth_m"]
    slowness = run["slowness"]
    return {
        "kind": "acoustic_map",
        "job_id": job_id,
        "cache_dir": handle["cache_dir"],
        "well_id": handle.get("well_id"),
        "mode": mode,
        "depth_min_m": float(depth[0]) if depth.size else None,
        "depth_max_m": float(depth[-1]) if depth.size else None,
        "slowness_min": float(slowness[0]) if slowness.size else None,
        "slowness_max": float(slowness[-1]) if slowness.size else None,
        "n_levels": int(depth.size),
        "status": "done",
    }


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------


def _number(value: Any, default: float) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return float(default)


def _tool_label(tool: dict[str, Any] | None) -> str:
    if not tool:
        return "unknown tool"
    for key in ("description", "trademark_name", "name"):
        value = str(tool.get(key) or "").strip()
        if value:
            return value
    return "unknown tool"


def _depth_range(config: dict[str, Any], handle: dict[str, Any]):
    raw = config.get("depthRange")
    if not raw:
        return None
    if isinstance(raw, (list, tuple)) and len(raw) == 2:
        low, high = raw
    else:
        low, high = config.get("depthMin"), config.get("depthMax")
    try:
        low = float(low) if low is not None else None
        high = float(high) if high is not None else None
    except (TypeError, ValueError) as exc:
        raise ValueError("The depth window must be two numbers in metres.") from exc
    if low is None and high is None:
        return None
    if low is not None and high is not None and low > high:
        raise ValueError("The depth window is inverted: the top is below the bottom.")
    return (low, high)


ACOUSTIC_FORMAT_NODE = NodeDef(
    type="acoustic_format",
    inputs=(PortDef("scope", "scope"),),
    outputs=(
        PortDef("waveform", "acoustic_waveform"),
        PortDef("summary", "run_summary"),
    ),
    default_skill=FORMAT_SKILL,
    execute=execute_format,
)

ACOUSTIC_STC_NODE = NodeDef(
    type="acoustic_stc",
    inputs=(PortDef("waveform", "acoustic_waveform"),),
    outputs=(
        PortDef("slowness", "curve_float"),
        PortDef("coherence", "curve_float"),
        PortDef("projection", "acoustic_map"),
        PortDef("summary", "run_summary"),
    ),
    default_skill=STC_SKILL,
    execute=execute_stc,
)
